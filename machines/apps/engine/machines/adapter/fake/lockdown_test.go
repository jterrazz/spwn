package fake

import (
	"errors"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

// invariant: a guest its lockdown locked takes station's key as its image's
// own account alone: the image's published password is refused, to that
// account as to any, and so is the key as another user.
func TestALockedGuestTakesTheKeyAsItsImagesAccountAndNoPassword(t *testing.T) {
	login := world.ImageLogin{User: catalog.UpstreamLogin.User, Password: catalog.UpstreamLogin.Password}
	w := &world.World{ThisMac: "this-mac"}
	w.Mac("this-mac").VMs["mac-1"] = &world.VM{PID: 1001, Guest: &world.Guest{Login: &login}}
	guests := GuestsOf(w, "this-mac")
	byPassword := contract.GuestTarget{VM: "mac-1", User: login.User, Password: login.Password}
	byKey := contract.GuestTarget{VM: "mac-1", User: login.User}

	if _, err := guests.Dial(t.Context(), byKey); !errors.Is(err, contract.ErrLoginRefused) {
		t.Fatalf("a fresh clone took station's key: %v", err)
	}
	g, err := guests.Dial(t.Context(), byPassword)
	if err != nil {
		t.Fatal(err)
	}
	if made, err := g.Exec(t.Context(), contract.GuestCommand{Line: catalog.LockdownFolder}); err != nil || made.Code != 0 {
		t.Fatal(made, err)
	}
	values := strings.Join([]string{"ssh-ed25519 AAAA station", login.User, login.Password, "0000"}, "\n") + "\n"
	ran, err := g.Exec(t.Context(), contract.GuestCommand{Line: catalog.LockdownLine(lockdownFolder), Stdin: strings.NewReader(values)})
	if err != nil || ran.Code != 0 {
		t.Fatalf("the lockdown answered %d %q, %v", ran.Code, ran.Stderr, err)
	}

	if _, err := guests.Dial(t.Context(), byPassword); !errors.Is(err, contract.ErrLoginRefused) {
		t.Errorf("a locked guest took its image's default password: %v", err)
	}
	if _, err := guests.Dial(t.Context(), contract.GuestTarget{VM: "mac-1", User: "you"}); !errors.Is(err, contract.ErrLoginRefused) {
		t.Errorf("a locked guest took station's key as another user: %v", err)
	}
	if _, err := guests.Dial(t.Context(), contract.GuestTarget{VM: "mac-1", User: "you", Password: login.Password}); !errors.Is(err, contract.ErrLoginRefused) {
		t.Errorf("a locked guest took a password as another user: %v", err)
	}
	locked, err := guests.Dial(t.Context(), byKey)
	if err != nil {
		t.Fatalf("a locked guest refuses station's key as its image's account: %v", err)
	}
	if marker, err := locked.Exec(t.Context(), contract.GuestCommand{Line: catalog.LockedLine}); err != nil || marker.Code != 0 {
		t.Errorf("a locked guest's marker reads %d, %v; want it written", marker.Code, err)
	}
	if got := w.Macs["this-mac"].VMs["mac-1"].Guest; got.Login != nil || got.User != login.User {
		t.Errorf("the guest is %+v after its lockdown; want no login of its image's, and its key held by %s", got, login.User)
	}
}

// invariant: a lockdown asked for an account the image does not ship is
// refused before its lock: the image's login stays, and no user is made.
func TestALockdownForAnAccountTheImageDoesNotShipLocksNothing(t *testing.T) {
	login := world.ImageLogin{User: "runner", Password: "runner"}
	w := &world.World{ThisMac: "this-mac"}
	w.Mac("this-mac").VMs["mac-1"] = &world.VM{PID: 1001, Guest: &world.Guest{Login: &login}}
	g, err := GuestsOf(w, "this-mac").Dial(t.Context(), contract.GuestTarget{VM: "mac-1", User: login.User, Password: login.Password})
	if err != nil {
		t.Fatal(err)
	}
	values := strings.Join([]string{"ssh-ed25519 AAAA station", catalog.UpstreamLogin.User, catalog.UpstreamLogin.Password, "0000"}, "\n") + "\n"
	ran, err := g.Exec(t.Context(), contract.GuestCommand{Line: catalog.LockdownLine(lockdownFolder), Stdin: strings.NewReader(values)})
	if err != nil || ran.Code == 0 {
		t.Fatalf("the lockdown answered %d, %v; want it refused", ran.Code, err)
	}
	if got := w.Macs["this-mac"].VMs["mac-1"].Guest; got.Login == nil || got.User != "" {
		t.Errorf("the guest is %+v after a refused lockdown; want its image's login kept and no key held", got)
	}
}
