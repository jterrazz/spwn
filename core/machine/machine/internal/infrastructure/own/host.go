package own

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"path"
	"slices"
	"strings"
	"sync"
	"time"

	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: how often a watch looks at the fleet.
const every = time.Second

// value: the machines the engine made on this Mac, run by the hypervisor it is handed, each known by its record in
// the engine's memory. The hypervisor is opened at the first call that needs it, and a hypervisor that cannot be
// opened fails every call with its cause.
type Host struct {
	Open  func(ctx context.Context) (hypervisor.Hypervisor, error)
	Book  record.Book[Record]
	Clock func() time.Time
	// value: how long a guest is given to end its own run when it is stopped, and how often it is looked at; zero is
	// two minutes and a second.
	Grace, Look time.Duration
	// value: the port of root in a guest, over the guest's own run, as `core/engine/system` gives it; none sends no
	// poweroff, so every stop is the hard stop.
	Root func(name string, made bool, run func(ctx context.Context, argv []string) (systemcontract.Ran, error)) systemcontract.RootPort
	// value: the owner's home, the only place a machine shares a folder of: its absolute path, and the door of its
	// files, which reaches a folder by its path from the home with no link followed. None shares nothing.
	Home func(ctx context.Context) (Home, error)
	// value: the folders of the home no machine shares, nor one above them, read again at each start.
	Unshared []string
	// value: whether a machine made from the image of that name is locked down before it reaches the network, as
	// `core/machine/image` says it, an image built here included; none says no image is. An image it cannot answer for
	// refuses the start.
	Locks func(ctx context.Context, image string) (bool, error)
	// value: this Mac's key, which a lockdown puts in for the guest's user `admin` and proves before it takes the
	// password away; with none, a lockdown refuses, as `Keyless`.
	Keys Keys
	// value: the dial of a guest's own sshd at an address, as `admin`, answered only by the host key of the print
	// handed; none dials nothing.
	Reach func(ctx context.Context, address, fingerprint string) (Shell, error)
	// value: how long a guest that booted is given to print its host key; zero is two minutes.
	Boot time.Duration
	// value: the shelf the record is kept on, and the carry of every other store whose keys or documents name a
	// machine, each handed by the brick that keeps it, which a rename runs with its record in one step; with no
	// shelf, nothing is renamed.
	Shelf   record.Shelf
	Carries []record.Carry
	// value: what follows a rename done outside the memory, told the old name and the new once the machine is whole
	// under the new; nothing it does undoes the rename.
	Follow func(ctx context.Context, from, to string)
	// value: the names a rename of this engine is moving now, which no read puts back.
	mu     sync.Mutex
	moving map[string]bool
	// value: the files Spwn keeps for the owner's own ssh; none keeps none.
	SSH *SSH
}

// value: the print of the host key pinned in the record of the machine of that name; empty when it holds none, or
// when no record says Spwn made it.
func (h *Host) Pinned(ctx context.Context, name string) (string, error) {
	kept, found, err := h.Book.Get(ctx, name)
	if err != nil || !found || kept.HostKey == "" {
		return "", err
	}
	return Fingerprint(kept.HostKey)
}

// invariant: a machine is dialed at the address its hypervisor says it runs at, and only under the print handed: the
// address proves nothing, the host key that answers does.
func (h *Host) Dial(ctx context.Context, name, fingerprint string) (Shell, error) {
	if h.Reach == nil {
		return nil, errors.New("this engine dials no machine")
	}
	opened, err := h.Open(ctx)
	if err != nil {
		return nil, err
	}
	address, err := opened.Located(ctx, name)
	switch {
	case err != nil:
		return nil, err
	case address == "":
		return nil, errors.New("no address of it was found")
	}
	return h.Reach(ctx, address, fingerprint)
}

// value: the owner's home as a share is read through: where it is, the door of its files, and the home the system's
// list of users gives the owner's account, which HOME may name apart; empty when it names none.
type Home struct {
	Path    string
	Files   systemcontract.Files
	Account string
}

// invariant: a folder is shared only once the door of the home reached it as a folder by its path, with no link on
// the way, and `apart` found it apart from all no machine shares; it is then handed to the run by the home's path and
// its own, under its last name as its tag, beside the device and number the door read it by. A folder refused is
// `contract.BadMount`, and nothing is shared.
func (h *Host) shares(ctx context.Context, mounts []string) (shared, error) {
	if len(mounts) == 0 {
		return shared{}, nil
	}
	if h.Home == nil {
		return shared{}, contract.BadMount.Of(mounts[0])
	}
	home, err := h.Home(ctx)
	if err != nil {
		return shared{}, err
	}
	out := shared{home: home, folders: mounts, shares: make([]hypervisor.Share, len(mounts)), seen: make([]systemcontract.Identity, len(mounts))}
	for i, folder := range mounts {
		if _, err := domain.Mounts(folder, h.Unshared); err != nil {
			return shared{}, err
		}
		seen, err := home.Files.Identity(ctx, folder)
		if err != nil {
			return shared{}, contract.BadMount.Because(folder, err)
		}
		if err := h.apart(ctx, home, folder); err != nil {
			return shared{}, err
		}
		out.shares[i], out.seen[i] = hypervisor.Share{Folder: path.Join(home.Path, folder), Tag: path.Base(folder)}, seen
	}
	return out, nil
}

// value: the folders a run shares, as the door read them before the run: the home, each folder by its path from it,
// the share handed to the hypervisor, and the device and number it had.
type shared struct {
	home    Home
	folders []string
	shares  []hypervisor.Share
	seen    []systemcontract.Identity
}

// invariant: the hypervisor is handed a path, which it opens itself, so once a run started each folder it shares is
// read again by the door of the home: one that is no longer the folder that was read, by its device and its number, a
// link above all, stops the machine hard, and the start is `contract.BadMount`.
func (s shared) still(ctx context.Context, opened hypervisor.Hypervisor, name string) error {
	for i, folder := range s.folders {
		now, err := s.home.Files.Identity(ctx, folder)
		if err == nil && now == s.seen[i] {
			continue
		}
		why := contract.BadMount.Of(folder + ": it changed since it was read, so the machine was stopped")
		if err := opened.Stop(context.WithoutCancel(ctx), name); err != nil {
			return errors.Join(why, err)
		}
		return why
	}
	return nil
}

// invariant: a folder shared is told from what no machine shares by the device and the number of each folder, as the
// door knows them, never by a name: it is neither inside nor above a folder of Unshared, in the home or in the
// account's home when that lies below it, nor the home or the account's home, nor above either. So a name of another
// case, a link standing for one of them, or a HOME above the account's own home reaches none. A door that cannot
// answer refuses the folder.
func (h *Host) apart(ctx context.Context, home Home, folder string) error {
	kept := slices.Clone(h.Unshared)
	homes := []string{}
	if below, ok := strings.CutPrefix(home.Account, strings.TrimSuffix(home.Path, "/")+"/"); ok && home.Account != "" {
		homes = append(homes, below)
		for _, each := range h.Unshared {
			kept = append(kept, path.Join(below, each))
		}
	}
	inside, err := home.Files.Under(ctx, folder, kept)
	if err != nil || inside {
		return contract.BadMount.Of(folder)
	}
	for _, each := range append(homes, kept...) {
		holds, err := home.Files.Under(ctx, each, []string{folder})
		if err != nil || holds {
			return contract.BadMount.Of(folder)
		}
	}
	return nil
}

// invariant: the fleet is the guests that hold a record: a guest of the folder with no record was made by hand and
// is never listed, and a record whose guest is gone is not listed either.
func (h *Host) Machines(ctx context.Context) ([]domain.Machine, error) {
	opened, err := h.Open(ctx)
	if err != nil {
		return nil, err
	}
	guests, err := opened.Guests(ctx)
	if err != nil {
		return nil, err
	}
	records, _, err := h.Book.List(ctx)
	if err != nil {
		return nil, err
	}
	made := map[string]Record{}
	for _, entry := range records {
		made[entry.Key] = entry.Document
		if entry.Document.Renaming != "" && !h.inFlight(entry.Key) {
			if err := h.putBack(ctx, opened, guests, entry.Key, entry.Document.Renaming); err != nil {
				return nil, err
			}
			if guests, err = opened.Guests(ctx); err != nil {
				return nil, err
			}
		}
	}
	fleet := []domain.Machine{}
	for _, guest := range guests {
		kept, ours := made[guest.Name]
		if !ours {
			continue
		}
		state := domain.Stopped
		if guest.Running {
			state = domain.Running
		}
		system := kept.System
		if system == unread {
			system = domain.MacOS
		}
		fleet = append(fleet, domain.Machine{Name: guest.Name, State: state, System: system, Disk: guest.Disk, Ephemeral: kept.Ephemeral})
	}
	return fleet, nil
}

// invariant: only a machine with the record that Spwn made it is started. One whose image declares a lockdown is
// started onto the network, handing the hypervisor its lockdown, which runs behind the Mac first at every start; any
// other machine is started behind the Mac alone. It
// shares the folders its record names, each read again by the door of the home at this start, so a folder swapped for
// a link since its create is refused and nothing boots, and read once more once it runs, by `still`.
func (h *Host) Start(ctx context.Context, name string) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	kept, found, err := h.Book.Get(ctx, name)
	if err != nil {
		return err
	}
	if !found {
		return contract.NoMachine.Of(name)
	}
	shares, err := h.shares(ctx, kept.Mounts)
	if err != nil {
		return err
	}
	locks := false
	if h.Locks != nil {
		if locks, err = h.Locks(ctx, kept.Image); err != nil {
			return err
		}
	}
	if locks {
		err := opened.Start(ctx, name, hypervisor.Bridged, lockdown{host: h, opened: opened}, shares.shares)
		if is(err, hypervisor.Unlocked) || is(err, hypervisor.Unaddressed) {
			return contract.Unlocked.Because(name, err)
		}
		if err != nil {
			return err
		}
		return shares.still(ctx, opened, name)
	}
	if err := opened.Start(ctx, name, hypervisor.Behind, nil, shares.shares); err != nil {
		return err
	}
	if err := shares.still(ctx, opened, name); err != nil {
		return err
	}
	if err := h.pinBehind(ctx, opened, name); err != nil {
		return err
	}
	system := kept.System
	if system == unread {
		system = domain.MacOS
	}
	return h.keyBehind(ctx, opened, name, system)
}

// value: how long a guest that booted is given to print its host key over the hypervisor's channel, and the first
// and the longest wait between two asks.
const (
	boot      = 2 * time.Minute
	firstWait = 250 * time.Millisecond
	longest   = 5 * time.Second
)

// invariant: a machine never locked down is pinned from its own boot, over the hypervisor's channel into the guest
// and never over the network, so its host key is never taken on its first use: the key it prints at its first boot
// is pinned in its record, and every later boot must print that same key. A guest whose agent does not answer yet,
// or whose sshd has not made its key yet, is asked again, each wait twice the one before, until its Boot is spent. A
// guest that printed none by then, or that prints another, is stopped and answers `machine.unpinned`, so it is never
// dialed.
func (h *Host) pinBehind(ctx context.Context, opened hypervisor.Hypervisor, name string) error {
	err := h.printedKey(ctx, opened, name)
	if err != nil {
		if stopped := opened.Stop(context.WithoutCancel(ctx), name); stopped != nil {
			err = errors.Join(err, stopped)
		}
		return contract.Unpinned.Because(name, err)
	}
	return nil
}

func (h *Host) printedKey(ctx context.Context, opened hypervisor.Hypervisor, name string) error {
	deadline, wait := time.Now().Add(cmp.Or(h.Boot, boot)), firstWait
	for {
		ran, err := opened.Exec(ctx, name, slices.Concat([]string{printed.Command.Program}, printed.Command.Args))
		if err == nil {
			_, err = h.pin(ctx, name, systemcontract.Ran{Output: ran.Output, Exit: ran.Exit})
			if !errors.Is(err, unprinted) {
				return err
			}
		}
		left := time.Until(deadline)
		if left <= 0 {
			return err
		}
		select {
		case <-ctx.Done():
			return errors.Join(err, ctx.Err())
		case <-time.After(min(wait, left)):
		}
		wait = min(2*wait, longest)
	}
}

// invariant: a machine never locked down is given this Mac's device key for its user `admin` at each of its boots,
// over the hypervisor's channel and as root through the one port of root, once its host key is pinned and before
// anything dials it, so a dial signing with that key is let in, whatever its system. A Mac with no device key puts
// nothing in, so a dial says why; a step that fails stops the machine, and the start answers `machine.unreached`.
func (h *Host) keyBehind(ctx context.Context, opened hypervisor.Hypervisor, name, system string) error {
	if h.Keys == nil || h.Root == nil {
		return nil
	}
	install, err := h.Keys.Install(ctx, system)
	if errors.Is(err, Unkeyed) {
		return nil
	}
	if err == nil {
		err = h.rooted(ctx, opened, name, install)
	}
	if err != nil {
		why := contract.Unreached.Because(name+": this Mac's key was not put in for its user admin, so it was stopped", err)
		if stopped := opened.Stop(context.WithoutCancel(ctx), name); stopped != nil {
			return errors.Join(why, stopped)
		}
		return why
	}
	return nil
}

// invariant: the steps run as root only through the one port of root, handed whether this host holds the record that
// Spwn made the guest, each in its order until one fails.
func (h *Host) rooted(ctx context.Context, opened hypervisor.Hypervisor, name string, steps []systemcontract.Admin) error {
	made, err := h.Made(ctx, name)
	if err != nil {
		return err
	}
	run := func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
		ran, err := opened.Exec(ctx, name, argv)
		return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
	}
	authorized, err := h.Root(name, made, run).Authorize(ctx, steps)
	if err != nil {
		return err
	}
	defer func() { _ = authorized.End(context.WithoutCancel(ctx)) }()
	return answered(ctx, authorized, steps)
}

// invariant: a machine is stopped by its own shutdown first: its poweroff line is sent through its dial, and a guest
// that took it, or is already going down, is given its grace to end its run; one that never answered, refused while
// not going down, or outlived its grace is stopped hard by the hypervisor.
func (h *Host) Stop(ctx context.Context, name string) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	system := domain.MacOS
	if fleet, err := h.Machines(ctx); err == nil {
		if machine, err := domain.Find(fleet, name); err == nil {
			system = machine.System
		}
	}
	run := func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
		ran, err := opened.Exec(ctx, name, argv)
		return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
	}
	poweroff := h.powerOff(ctx, name, system, run)
	var down *domain.Answer
	if line := domain.GoingDown(system); line != nil && !poweroff.Dropped && poweroff.Exit != 0 {
		ran, err := run(ctx, line)
		down = &domain.Answer{Exit: ran.Exit, Dropped: err != nil}
	}
	if domain.Ends(poweroff, down) == domain.OwnShutdown && h.ended(ctx, opened, name) {
		return nil
	}
	return opened.Stop(ctx, name)
}

// invariant: the poweroff runs as root through the one port of root, handed whether this host holds the record that
// Spwn made the guest, never a constant; a port that refuses it, or a record that cannot be read, is a poweroff that
// never answered.
func (h *Host) powerOff(ctx context.Context, name, system string, run func(context.Context, []string) (systemcontract.Ran, error)) domain.Answer {
	program, words := domain.PowerOff(system)
	command := systemcontract.Command{Program: program, Args: words}
	if h.Root == nil {
		return domain.Answer{Dropped: true}
	}
	made, err := h.Made(ctx, name)
	if err != nil {
		return domain.Answer{Dropped: true}
	}
	authorized, err := h.Root(name, made, run).Authorize(ctx, []systemcontract.Admin{{Does: "power the machine " + name + " off", Command: command}})
	if err != nil {
		return domain.Answer{Dropped: true}
	}
	defer func() { _ = authorized.End(context.WithoutCancel(ctx)) }()
	ran, err := authorized.Run(ctx, command)
	return domain.Answer{Exit: ran.Exit, Dropped: err != nil}
}

// value: how long a guest is given to end its own run, and how often it is looked at meanwhile.
const (
	grace = 2 * time.Minute
	look  = time.Second
)

// value: whether the guest ended its run within its grace.
func (h *Host) ended(ctx context.Context, opened hypervisor.Hypervisor, name string) bool {
	deadline := time.Now().Add(cmp.Or(h.Grace, grace))
	for {
		guests, err := opened.Guests(ctx)
		if err != nil {
			return false
		}
		if !slices.ContainsFunc(guests, func(g hypervisor.Guest) bool { return g.Name == name && g.Running }) {
			return true
		}
		if time.Now().After(deadline) {
			return false
		}
		select {
		case <-ctx.Done():
			return false
		case <-time.After(cmp.Or(h.Look, look)):
		}
	}
}

// invariant: the record that says Spwn made the machine is written before the guest is made, so no guest of the
// engine's making is ever left without one; a make that fails takes its record back, and its guest when one was made.
// A name a guest or a record holds is taken, and nothing is made over it. A disk under the image's, or under 256G for
// a machine running macOS, is refused; a machine running macOS made from an image of a smaller disk is given 256G.
func (h *Host) Create(ctx context.Context, order domain.Order) error {
	name, image := order.Name, order.Image
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	guests, err := opened.Guests(ctx)
	if err != nil {
		return err
	}
	source := -1
	for i, guest := range guests {
		if guest.Name == name {
			return contract.Taken.Of(name)
		}
		if guest.Name == image {
			source = i
		}
	}
	if source >= 0 {
		if _, err := domain.Disk(name, "", guests[source].Disk, order.Size.Disk); err != nil {
			return err
		}
	}
	if _, err := h.shares(ctx, order.Mounts); err != nil {
		return err
	}
	err = h.Book.Amend(ctx, name, func(_ Record, found bool) ([]byte, error) {
		if found {
			return nil, contract.Taken.Of(name)
		}
		return Written(Record{Name: name, Image: image, System: unread, Made: h.Clock().UTC().Format(time.RFC3339), Ephemeral: order.Ephemeral, Mounts: order.Mounts})
	})
	if err != nil {
		return err
	}
	made, err := opened.Create(ctx, name, image)
	if err != nil {
		return h.forget(ctx, nil, name, refused(name, image, err))
	}
	if source < 0 {
		return h.forget(ctx, opened, name, contract.NoImage.Of(image))
	}
	disk, err := domain.Disk(name, string(made.System), guests[source].Disk, order.Size.Disk)
	if err != nil {
		return h.forget(ctx, opened, name, err)
	}
	size := hypervisor.Size{CPUs: order.Size.CPUs, Memory: order.Size.Memory, Disk: disk}
	if err := opened.Resize(ctx, name, size); err != nil {
		return h.forget(ctx, opened, name, err)
	}
	return h.Book.Amend(ctx, name, func(kept Record, _ bool) ([]byte, error) {
		kept.System = string(made.System)
		return Written(kept)
	})
}

// invariant: a make that fails leaves nothing: its guest, when one was made, is deleted before its record, so a guest
// of the engine's making is never left without one.
func (h *Host) forget(ctx context.Context, opened hypervisor.Hypervisor, name string, why error) error {
	ctx = context.WithoutCancel(ctx)
	if opened != nil {
		if err := opened.Delete(ctx, name); err != nil {
			return errors.Join(why, err)
		}
	}
	if err := h.Book.Delete(ctx, name); err != nil {
		return errors.Join(why, err)
	}
	return why
}

func (h *Host) Resize(ctx context.Context, name string, size domain.Size) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	err = opened.Resize(ctx, name, hypervisor.Size{CPUs: size.CPUs, Memory: size.Memory, Disk: size.Disk})
	if is(err, hypervisor.Running) {
		return contract.Running.Of(name)
	}
	return err
}

func refused(name, image string, err error) error {
	switch {
	case is(err, hypervisor.Taken):
		return contract.Taken.Because(name, failure.From(err).Cause)
	case is(err, hypervisor.Missing):
		return contract.NoImage.Of(image)
	}
	return err
}

// invariant: a running machine is not deleted; a machine deleted loses its record only once its guest is gone, so a
// delete that fails leaves the machine known as Spwn's.
func (h *Host) Delete(ctx context.Context, name string) error {
	fleet, err := h.Machines(ctx)
	if err != nil {
		return err
	}
	machine, err := domain.Find(fleet, name)
	if err != nil {
		return err
	}
	if err := domain.Deletable(machine); err != nil {
		return err
	}
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	if err := opened.Delete(ctx, name); err != nil {
		if is(err, hypervisor.Running) {
			return contract.Running.Of(name)
		}
		return err
	}
	return h.Book.Delete(ctx, name)
}

func (h *Host) Watch(ctx context.Context, changed func()) error {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			changed()
		}
	}
}

func (h *Host) Run(ctx context.Context, name string, command []string) (string, int, error) {
	opened, err := h.Open(ctx)
	if err != nil {
		return "", 0, err
	}
	ran, err := opened.Exec(ctx, name, command)
	return ran.Output, ran.Exit, err
}

// invariant: only a machine the engine made has its console read: a guest made by hand is no machine here.
func (h *Host) Console(ctx context.Context, name string, lines int) ([]string, error) {
	made, err := h.Made(ctx, name)
	if err != nil {
		return nil, err
	}
	if !made {
		return nil, contract.NoMachine.Of(name)
	}
	opened, err := h.Open(ctx)
	if err != nil {
		return nil, err
	}
	return opened.Console(ctx, name, lines)
}

// invariant: a guest another brick of the engine makes, an image's build guest, is written down as Spwn's before it is
// made, under a name no guest and no record holds, with the image it is made from and its system unread; its record is
// taken back by the brick that made it, once its guest is gone.
func (h *Host) Mark(ctx context.Context, name, image string) error {
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	guests, err := opened.Guests(ctx)
	if err != nil {
		return err
	}
	if slices.ContainsFunc(guests, func(g hypervisor.Guest) bool { return g.Name == name }) {
		return contract.Taken.Of(name)
	}
	return h.Book.Amend(ctx, name, func(_ Record, found bool) ([]byte, error) {
		if found {
			return nil, contract.Taken.Of(name)
		}
		return Written(Record{Name: name, Image: image, System: unread, Made: h.Clock().UTC().Format(time.RFC3339)})
	})
}

func (h *Host) Unmark(ctx context.Context, name string) error {
	return h.Book.Delete(ctx, name)
}

// invariant: a guest an image is made from keeps no login its base gave that Spwn did not lock. On Linux the password
// of `admin` is locked as root, through the one port of root, handed whether this host holds the record that Spwn
// made the guest, so a guest with no record runs nothing; a step that answers another exit than 0 refuses. A macOS
// guest keeps it: the lockdown every machine made from its image runs at each start takes it away before the machine
// reaches the network, once this Mac's key is in, which no build guest can prove. Any other system is refused.
func (h *Host) Seal(ctx context.Context, name string, system hypervisor.System) error {
	switch system {
	case hypervisor.MacOS:
		return nil
	case hypervisor.Linux:
	default:
		return errors.New(name + " runs no system whose own login Spwn knows how to lock: " + string(system))
	}
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	made, err := h.Made(ctx, name)
	if err != nil {
		return err
	}
	if h.Root == nil {
		return systemcontract.NotMade.Of(name)
	}
	run := func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
		ran, err := opened.Exec(ctx, name, argv)
		return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
	}
	authorized, err := h.Root(name, made, run).Authorize(ctx, []systemcontract.Admin{sealed})
	if err != nil {
		return err
	}
	defer func() { _ = authorized.End(context.WithoutCancel(ctx)) }()
	return answered(ctx, authorized, []systemcontract.Admin{sealed})
}

// invariant: a machine is renamed only stopped, with its record, under a name no guest and no record holds. The record
// says the rename first, then the guest is renamed, then one step of the memory moves the record, its pin, its mounts
// and its image with it, under the new name, beside every store it carries; a step that fails puts the guest back
// under the old name, so the machine is whole under one name or the other, never split. An engine that ends between
// the two leaves the record saying the rename, and the next read puts the guest back under the old name. Once whole
// under the new name, what follows a rename outside the memory is told it.
func (h *Host) Rename(ctx context.Context, from, to string) error {
	if h.Shelf == nil {
		return errors.New("this engine keeps no memory to rename a machine in")
	}
	opened, err := h.Open(ctx)
	if err != nil {
		return err
	}
	h.hold(from, true)
	defer h.hold(from, false)
	guests, err := opened.Guests(ctx)
	if err != nil {
		return err
	}
	at := slices.IndexFunc(guests, func(g hypervisor.Guest) bool { return g.Name == from })
	switch {
	case at < 0:
		return contract.NoMachine.Of(from)
	case guests[at].Running:
		return contract.Running.Of(from)
	case slices.ContainsFunc(guests, func(g hypervisor.Guest) bool { return g.Name == to }):
		return contract.Taken.Of(to)
	}
	if _, found, err := h.Book.Get(ctx, to); err != nil || found {
		return cmp.Or(err, error(contract.Taken.Of(to)))
	}
	err = h.Book.Amend(ctx, from, func(kept Record, found bool) ([]byte, error) {
		if !found {
			return nil, contract.NoMachine.Of(from)
		}
		kept.Renaming = to
		return Written(kept)
	})
	if err != nil {
		return err
	}
	if err := opened.Rename(ctx, from, to); err != nil {
		return errors.Join(renamed(from, to, err), h.settled(ctx, opened, from, to))
	}
	moves := []record.Move{{Store: Store.Name, Row: func(key string, current []byte) (string, []byte, bool, error) {
		if key != from {
			return key, current, false, nil
		}
		var kept Record
		if err := json.Unmarshal(current, &kept); err != nil {
			return "", nil, false, err
		}
		kept.Name, kept.Renaming = to, ""
		next, err := Written(kept)
		if err != nil {
			return "", nil, false, err
		}
		if _, refusals := Document.Judge(Store.Name+"/"+to, next); len(refusals) > 0 {
			return "", nil, false, record.Unfit.Because(Store.Name+"/"+to, refusals)
		}
		return to, next, true, nil
	}}}
	for _, carry := range h.Carries {
		moves = append(moves, carry(from, to))
	}
	if err := h.Shelf.Rekey(ctx, moves); err != nil {
		if is(err, record.Held) {
			err = contract.Taken.Because(to, err)
		}
		return errors.Join(err, h.settled(ctx, opened, from, to))
	}
	if h.Follow != nil {
		h.Follow(context.WithoutCancel(ctx), from, to)
	}
	return nil
}

// value: a rename that failed, put back whole under the old name, whatever the guest's name is now.
func (h *Host) settled(ctx context.Context, opened hypervisor.Hypervisor, from, to string) error {
	ctx = context.WithoutCancel(ctx)
	guests, err := opened.Guests(ctx)
	if err != nil {
		return err
	}
	return h.putBack(ctx, opened, guests, from, to)
}

// invariant: a record that says a rename no rename of this engine is moving is put back whole under its own name: its
// guest, when it stands under the new name alone, is renamed back, then the record says no rename. A guest that
// stands under neither name is left as it is, and so is the record.
func (h *Host) putBack(ctx context.Context, opened hypervisor.Hypervisor, guests []hypervisor.Guest, from, to string) error {
	there := func(name string) bool {
		return slices.ContainsFunc(guests, func(g hypervisor.Guest) bool { return g.Name == name })
	}
	switch {
	case there(from):
	case there(to):
		if _, found, err := h.Book.Get(ctx, to); err != nil || found {
			return err
		}
		if err := opened.Rename(ctx, to, from); err != nil {
			return err
		}
	default:
		return nil
	}
	return h.unsaid(ctx, from)
}

// value: the record of the machine of that name, saying no rename.
func (h *Host) unsaid(ctx context.Context, name string) error {
	return h.Book.Amend(context.WithoutCancel(ctx), name, func(kept Record, found bool) ([]byte, error) {
		if !found {
			return nil, contract.NoMachine.Of(name)
		}
		kept.Renaming = ""
		return Written(kept)
	})
}

func (h *Host) hold(name string, on bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.moving == nil {
		h.moving = map[string]bool{}
	}
	if on {
		h.moving[name] = true
		return
	}
	delete(h.moving, name)
}

func (h *Host) inFlight(name string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.moving[name]
}

// invariant: a rename the hypervisor refuses is said in the words of this brick: a guest that runs, a name taken.
func renamed(from, to string, err error) error {
	switch {
	case is(err, hypervisor.Running):
		return contract.Running.Of(from)
	case is(err, hypervisor.Taken):
		return contract.Taken.Because(to, failure.From(err).Cause)
	case is(err, hypervisor.Missing):
		return contract.NoMachine.Of(from)
	}
	return err
}

// value: whether the engine of this Mac made the machine of that name: its record is in the engine's memory.
func (h *Host) Made(ctx context.Context, name string) (bool, error) {
	_, found, err := h.Book.Get(ctx, name)
	return found, err
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}
