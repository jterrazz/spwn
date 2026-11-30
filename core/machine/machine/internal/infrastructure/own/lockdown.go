package own

import (
	"context"
	"errors"
	"regexp"
	"strconv"
	"strings"

	systemcontract "spwn.sh/core/engine/system/contract"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
)

// value: the lockdown of a guest running macOS, every step run as root inside it: its host key printed, so the
// first lockdown pins it; this Mac's key put in for its user `admin`, by the steps Keys names; the password of `admin`
// taken away, so it is reached by a key alone; the folder of its marker made, then the marker left; and the marker
// read back.
var (
	printed = systemcontract.Admin{Does: "print the host key of the machine", Command: systemcontract.Command{Program: "/bin/cat", Args: []string{"/etc/ssh/ssh_host_ed25519_key.pub"}}}
	closed  = systemcontract.Admin{Does: "take the password of its user admin away, so it is reached by a key alone", Command: systemcontract.Command{Program: "/usr/bin/dscl", Args: []string{".", "-delete", "/Users/admin", "ShadowHashData"}}}
	folder  = systemcontract.Admin{Does: "make the folder of the lockdown's marker", Command: systemcontract.Command{Program: "/bin/mkdir", Args: []string{"-p", "/var/db/spwn"}}}
	marked  = systemcontract.Admin{Does: "leave the marker of the lockdown", Command: systemcontract.Command{Program: "/usr/bin/touch", Args: []string{"/var/db/spwn/locked"}}}
	looked  = systemcontract.Admin{Does: "read the marker of the lockdown back", Command: systemcontract.Command{Program: "/bin/test", Args: []string{"-f", "/var/db/spwn/locked"}}}
)

// value: the one step that locks the login a Linux base of a registry gives its user `admin`, run as root in a guest an
// image is made from, before the image is saved: its password locked, so no machine made from the image is reached by
// the base's own password.
var sealed = systemcontract.Admin{Does: "lock the password of its user admin, which its base gave it", Command: systemcontract.Command{Program: "/usr/bin/passwd", Args: []string{"-l", "admin"}}}

// value: this Mac's key for the user `admin` of a guest: the steps run as root in the guest that put it in, and the
// login by that key, as `admin`, over the channel pinned to the guest's host key, which proves it took.
type Keys interface {
	Install() []systemcontract.Admin
	Prove(ctx context.Context, guest, hostKey string) error
}

// value: why a lockdown with no key of this Mac refuses, in the words its start fails with.
var Keyless = errors.New("no key of this Mac can be put in it yet for its user admin, so its password is kept and it stays off the network: `machines ssh` gives this Mac that key")

// value: a host key as its print says it: its type, `ssh-ed25519`, then its key in base64; a comment after them is
// not part of it.
var hostKey = regexp.MustCompile(`^ssh-ed25519 [A-Za-z0-9+/]{68}$`)

// value: the lockdown a start onto the network hands the hypervisor, for the machine of one record.
type lockdown struct {
	host   *Host
	opened hypervisor.Hypervisor
}

// invariant: the lockdown runs as root only through the one port of root, handed whether this host holds the record
// that Spwn made the guest, read again here and never a constant: a guest with no record runs nothing. The host key
// the guest prints is pinned in its record at its first lockdown, and kept there whatever follows, the dial dropped
// after the print included; a guest that prints another key than the one pinned, or no key, is not locked down, and
// nothing more runs in it. The password of `admin` is taken away only once this Mac's key is in and a login by it
// over the pinned channel answered: with no key to put in, the lockdown refuses after the pin as `Keyless`, and the
// password stays, so the owner is never locked out. The marker is read back only after every step answered.
func (l lockdown) Lock(ctx context.Context, guest, _ string) (hypervisor.Marker, error) {
	made, err := l.host.Made(ctx, guest)
	if err != nil {
		return hypervisor.Marker{}, err
	}
	run := func(ctx context.Context, argv []string) (systemcontract.Ran, error) {
		ran, err := l.opened.Exec(ctx, guest, argv)
		return systemcontract.Ran{Output: ran.Output, Exit: ran.Exit}, err
	}
	if l.host.Root == nil {
		return hypervisor.Marker{}, systemcontract.NotMade.Of(guest)
	}
	steps := []systemcontract.Admin{printed}
	var install []systemcontract.Admin
	if l.host.Keys != nil {
		install = l.host.Keys.Install()
		steps = append(append(steps, install...), closed, folder, marked, looked)
	}
	authorized, err := l.host.Root(guest, made, run).Authorize(ctx, steps)
	if err != nil {
		return hypervisor.Marker{}, err
	}
	defer func() { _ = authorized.End(context.WithoutCancel(ctx)) }()
	said, err := authorized.Run(ctx, printed.Command)
	if err != nil {
		return hypervisor.Marker{}, err
	}
	key, err := l.pin(ctx, guest, said)
	if err != nil {
		return hypervisor.Marker{}, err
	}
	if l.host.Keys == nil {
		return hypervisor.Marker{}, Keyless
	}
	if err := answered(ctx, authorized, install); err != nil {
		return hypervisor.Marker{}, err
	}
	if err := l.host.Keys.Prove(ctx, guest, key); err != nil {
		return hypervisor.Marker{}, err
	}
	if err := answered(ctx, authorized, []systemcontract.Admin{closed, folder, marked}); err != nil {
		return hypervisor.Marker{}, err
	}
	ran, err := authorized.Run(ctx, looked.Command)
	if err != nil {
		return hypervisor.Marker{}, err
	}
	return hypervisor.Marker{Read: ran.Exit == 0}, nil
}

// invariant: each step runs in its order, and the first that fails or answers another exit than 0 ends the run.
func answered(ctx context.Context, authorized systemcontract.Authorized, steps []systemcontract.Admin) error {
	for _, step := range steps {
		ran, err := authorized.Run(ctx, step.Command)
		if err != nil {
			return err
		}
		if ran.Exit != 0 {
			return errors.New(step.Does + " answered exit " + strconv.Itoa(ran.Exit))
		}
	}
	return nil
}

// invariant: the print is the guest's host key, written as the record keeps it; the first print is pinned, and a
// print that is not the key pinned is refused and leaves the pin as it was. The key pinned is answered.
func (l lockdown) pin(ctx context.Context, guest string, said systemcontract.Ran) (string, error) {
	fields := strings.Fields(said.Output)
	if said.Exit != 0 || len(fields) < 2 || !hostKey.MatchString(fields[0]+" "+fields[1]) {
		return "", errors.New("it printed no host key")
	}
	key := fields[0] + " " + fields[1]
	return key, l.host.Book.Amend(ctx, guest, func(kept Record, found bool) ([]byte, error) {
		switch {
		case !found:
			return nil, systemcontract.NotMade.Of(guest)
		case kept.HostKey != "" && kept.HostKey != key:
			return nil, errors.New("it answers with a host key other than the one its first lockdown printed")
		}
		kept.HostKey = key
		return Written(kept)
	})
}
