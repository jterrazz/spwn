package calls

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/netip"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
)

var lockdownFolder = regexp.MustCompile(`^/tmp/station\.[A-Za-z0-9]+$`)

type Lockdown struct {
	// value: the image's own account, over the VM's known hosts: the login
	// a lockdown that never ran is run by.
	Login contract.GuestTarget
	// value: station's binary and the script, put in the folder
	// catalog.LockdownFolder makes, and the values the script reads on its
	// stdin.
	Binary, Script []byte
	Values         string
}

func (l Lockdown) Folder(made contract.GuestResult) (string, error) {
	dir := strings.TrimSpace(made.Stdout)
	if made.Code != 0 || !lockdownFolder.MatchString(dir) {
		return "", errors.New("its lockdown found no private folder: " + firstLine(cmpOr(made.Stderr, dir)))
	}
	return dir, nil
}

func (l Lockdown) Failed(code int, stderr string) error {
	if code == 0 {
		return nil
	}
	return errors.New("its lockdown exited " + strconv.Itoa(code) + ": " + firstLine(stderr))
}

func (s *Machinist) GuestTarget(ctx context.Context, vm string, at netip.AddrPort) (contract.GuestTarget, error) {
	// value: the target the engine dials a VM of this Mac by: its user and
	// the image key, its host key pinned in its own known hosts. A VM user
	// the rule refuses is no target; for a VM whose image carries a lockdown
	// it is a contract.LockdownError, so its VM is stopped. Preferences that
	// cannot be read are the dial's own error, met again at its next try.
	user, err := s.VMUser()
	if err == nil {
		return contract.GuestTarget{VM: vm, Address: at, User: user, Key: s.KeyPath(), KnownHosts: s.KnownHostsPath(vm)}, nil
	}
	var bad *model.BadVMUserError
	if !errors.As(err, &bad) {
		return contract.GuestTarget{}, err
	}
	locks, err := s.Locks(ctx, vm)
	if err != nil {
		return contract.GuestTarget{}, err
	}
	if !locks {
		return contract.GuestTarget{}, bad
	}
	return contract.GuestTarget{}, lockdownRefused(vm, bad)
}

func lockdownRefused(vm string, bad error) error {
	return &contract.LockdownError{Cause: bad.Error() + "; set vm_user in ~/.config/station/preferences.json, then start " + vm}
}

func (s *Machinist) FirstLoginOf(ctx context.Context, t contract.GuestTarget, refused error) (Lockdown, bool, error) {
	// invariant: a VM of an image station only fetches that refuses the
	// image key, or met on a Mac that holds no image key yet, has never had
	// it: its lockdown runs as catalog.UpstreamLogin, over the same known
	// hosts. Any other refusal is the dial's own.
	if !errors.Is(refused, contract.ErrLoginRefused) && s.h.Exists(t.Key) {
		return Lockdown{}, false, nil
	}
	return s.LockdownOf(ctx, t)
}

func (s *Machinist) lockdownImage(ctx context.Context, vm string) (catalog.Image, bool, error) {
	rec, err := s.VM(vm, "")
	if err != nil {
		return catalog.Image{}, false, err
	}
	img, _ := s.imageOf(ctx, rec.Image)
	return img, img.FirstLogin != "", nil
}

func (s *Machinist) Locks(ctx context.Context, vm string) (bool, error) {
	_, ok, err := s.lockdownImage(ctx, vm)
	return ok, err
}

func (s *Machinist) OwesLockdown(ctx context.Context, vm string) (bool, error) {
	// invariant: what gates a run on the Mac's network errs closed: a record
	// or an image that cannot be read is an error, never an image with no
	// lockdown.
	rec, err := s.VM(vm, "")
	if err != nil {
		return false, err
	}
	img, ok := s.imageOf(ctx, rec.Image)
	if !ok {
		return false, &model.UnknownImageError{Image: rec.Image}
	}
	return img.FirstLogin != "", nil
}

// value: a running VM's address, read on the network its record asks: the
// one its run is on once its engine has moved it there, and none before.
func (s *Machinist) address(ctx context.Context, vm string, wait time.Duration) (netip.Addr, error) {
	var on model.Network
	if rec, err := s.VM(vm, ""); err == nil {
		on.Bridged = rec.Network == model.Bridged
	}
	return s.engine.Address(ctx, vm, on, wait)
}

func (s *Machinist) LockdownOf(ctx context.Context, t contract.GuestTarget) (Lockdown, bool, error) {
	// invariant: the lockdown of a VM whose image carries one, the image
	// key made when it is missing; none for any other VM. A target user the
	// rule refuses is a contract.LockdownError, so its VM is stopped. What
	// cannot be read for it is its own error.
	img, ok, err := s.lockdownImage(ctx, t.VM)
	if err != nil || !ok {
		return Lockdown{}, false, err
	}
	cfg, err := s.prefs()
	if err != nil {
		return Lockdown{}, false, err
	}
	if bad := contract.CheckVMUser(t.User, cfg.VMUser == ""); bad != nil {
		return Lockdown{}, false, lockdownRefused(t.VM, bad)
	}
	script, err := catalog.Recipes.ReadFile(img.FirstLogin)
	if err != nil {
		return Lockdown{}, false, err
	}
	if s.o.GuestBinary == nil {
		return Lockdown{}, false, errors.New("the lockdown has no station binary to put in " + t.VM)
	}
	bin, err := s.o.GuestBinary()
	if err != nil {
		return Lockdown{}, false, err
	}
	pub, err := s.img.ImageKey(ctx)
	if err != nil {
		return Lockdown{}, false, err
	}
	sum := sha256.Sum256(bin)
	login := t
	login.User, login.Key, login.Password = catalog.UpstreamLogin.User, "", catalog.UpstreamLogin.Password
	values := strings.Join([]string{t.User, strings.TrimSpace(pub), login.User, login.Password, hex.EncodeToString(sum[:])}, "\n") + "\n"
	return Lockdown{Login: login, Binary: bin, Script: script, Values: values}, true, nil
}
