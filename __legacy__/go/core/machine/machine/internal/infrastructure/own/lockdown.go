package own

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"regexp"
	"strconv"
	"strings"

	systemcontract "spwn.sh/core/engine/system/contract"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/machine/internal/application/gateway"
)

// value: the lockdown of a guest running macOS, every step run as root inside it: its host key printed, so the
// first lockdown pins it; this Mac's key put in for its user `admin`, by the steps Keys names for macOS; the password
// of `admin` taken away, so it is reached by a key alone; the folder of its marker made, then the marker left; and the
// marker read back.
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

// value: this Mac's key for the user `admin` of a guest: the steps run as root in a guest of that system that put it
// in, and the login by that key, as `admin`, at the guest's address over the channel pinned to its host key, which
// proves it took.
type Keys interface {
	Install(ctx context.Context, system string) ([]systemcontract.Admin, error)
	Prove(ctx context.Context, address, hostKey string) error
}

// value: why a lockdown with no key of this Mac refuses, in the words its start fails with.
var Keyless = errors.New("no key of this Mac can be put in it for its user admin, so its password is kept and it stays off the network")

// value: why no step puts a key in: this Mac holds no device key, or none was handed.
var Unkeyed = errors.New("this Mac holds no device key")

// value: the public line of a key `authorized_keys` trusts, of the one type a device key is, a Secure Enclave's
// P-256 key.
var keyLine = regexp.MustCompile(`^ecdsa-sha2-nistp256 [A-Za-z0-9+/]+=*$`)

// value: this Mac's device key put in for the user `admin` of a guest, the one line its `authorized_keys` holds, and
// proved by a login at the guest's address over the dial pinned to its host key. Own answers the device key's public
// line.
type Keyed struct {
	Own   func(ctx context.Context) (string, error)
	Reach func(ctx context.Context, address, fingerprint string) (Shell, error)
}

// value: a guest's own sshd as a dial reached it, as the machine brick's gateway names it.
type Shell = gateway.Shell

// value: where the user `admin` of a guest of that system lives, the owner it gives its files, and the program that
// gives them: macOS's, and every other system's, a Linux's.
func admin(system string) (home, owner, chown string) {
	if system == string(hypervisor.MacOS) {
		return "/Users/admin", "admin:staff", "/usr/sbin/chown"
	}
	return "/home/admin", "admin:admin", "/bin/chown"
}

// invariant: the key's line reaches the guest as one word, never read by a shell as more: the step that writes it
// hands it as the shell's first parameter. The line is the device key's type and key alone, its comment dropped; a
// line that is not one P-256 key is refused before any step is named, and a Mac with no device key answers
// `Unkeyed`.
func (k Keyed) Install(ctx context.Context, system string) ([]systemcontract.Admin, error) {
	if k.Own == nil {
		return nil, Unkeyed
	}
	line, err := k.Own(ctx)
	if err != nil {
		return nil, errors.Join(Unkeyed, err)
	}
	fields := strings.Fields(line)
	if len(fields) < 2 {
		return nil, errors.New("this Mac's device key is not one line of a P-256 key")
	}
	own := fields[0] + " " + fields[1]
	if !keyLine.MatchString(own) {
		return nil, errors.New("this Mac's device key is not one line of a P-256 key")
	}
	home, owner, chown := admin(system)
	return []systemcontract.Admin{
		{Does: "make the folder of the keys its user admin trusts", Command: systemcontract.Command{Program: "/bin/mkdir", Args: []string{"-p", home + "/.ssh"}}},
		{Does: "trust this Mac's key alone for its user admin", Command: systemcontract.Command{Program: "/bin/sh", Args: []string{"-c", `umask 077 && printf '%s\n' "$1" > ` + home + `/.ssh/authorized_keys`, "sh", own}}},
		{Does: "give that folder to its user admin", Command: systemcontract.Command{Program: chown, Args: []string{"-R", owner, home + "/.ssh"}}},
		{Does: "close that folder to everyone but its user admin", Command: systemcontract.Command{Program: "/bin/chmod", Args: []string{"700", home + "/.ssh"}}},
	}, nil
}

// invariant: the login is proved only over a dial whose host key has the print of the one pinned, as `admin`, by a
// command that answered exit 0.
func (k Keyed) Prove(ctx context.Context, address, pinned string) error {
	if k.Reach == nil {
		return errors.New("this engine dials no machine")
	}
	fingerprint, err := Fingerprint(pinned)
	if err != nil {
		return err
	}
	shell, err := k.Reach(ctx, address, fingerprint)
	if err != nil {
		return err
	}
	defer func() { _ = shell.Close() }()
	said, err := shell.Run(ctx, []string{"/usr/bin/true"}, nil)
	switch {
	case err != nil:
		return err
	case said.Exit != 0:
		return errors.New("the login by this Mac's key answered exit " + strconv.Itoa(said.Exit))
	}
	return nil
}

// value: the print of a host key as the record pins it, `SHA256:` then the SHA-256 of its key in unpadded base64, as
// ssh writes it.
func Fingerprint(pinned string) (string, error) {
	fields := strings.Fields(pinned)
	if len(fields) != 2 || !hostKey.MatchString(pinned) {
		return "", errors.New("no host key is pinned")
	}
	blob, err := base64.StdEncoding.DecodeString(fields[1])
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(blob)
	return "SHA256:" + base64.RawStdEncoding.EncodeToString(sum[:]), nil
}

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
// at the guest's address over the pinned channel answered: with no key to put in, the lockdown refuses after the pin
// as `Keyless`, and the password stays, so the owner is never locked out. The marker is read back only after every
// step answered.
func (l lockdown) Lock(ctx context.Context, guest, address string) (hypervisor.Marker, error) {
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
	keyed, keyless := l.host.Keys, Keyless
	if keyed != nil {
		if install, err = keyed.Install(ctx, string(hypervisor.MacOS)); err != nil {
			keyed, keyless = nil, errors.Join(Keyless, err)
		} else {
			steps = append(append(steps, install...), closed, folder, marked, looked)
		}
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
	key, err := l.host.pin(ctx, guest, said)
	if err != nil {
		return hypervisor.Marker{}, err
	}
	if keyed == nil {
		return hypervisor.Marker{}, keyless
	}
	if err := answered(ctx, authorized, install); err != nil {
		return hypervisor.Marker{}, err
	}
	if err := keyed.Prove(ctx, address, key); err != nil {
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

// value: a guest that printed no host key, as its sshd has made none yet, or its agent ran no command.
var unprinted = errors.New("it printed no host key")

// invariant: the print is the guest's host key, written as the record keeps it; the first print is pinned, and a
// print that is not the key pinned is refused and leaves the pin as it was. The key pinned is answered. A first pin
// leads Spwn's block in the owner's ssh configuration and writes Spwn's own files again; a file of his or of Spwn's
// that cannot be written leaves the pin, and the lockdown, as they are: the next reach writes Spwn's files again.
func (h *Host) pin(ctx context.Context, guest string, said systemcontract.Ran) (string, error) {
	fields := strings.Fields(said.Output)
	if said.Exit != 0 || len(fields) < 2 || !hostKey.MatchString(fields[0]+" "+fields[1]) {
		return "", unprinted
	}
	key, first := fields[0]+" "+fields[1], false
	err := h.Book.Amend(ctx, guest, func(kept Record, found bool) ([]byte, error) {
		switch {
		case !found:
			return nil, systemcontract.NotMade.Of(guest)
		case kept.HostKey != "" && kept.HostKey != key:
			return nil, errors.New("it answers with a host key other than the one its first boot printed")
		}
		first = kept.HostKey == ""
		kept.HostKey = key
		return Written(kept)
	})
	if err == nil && first {
		_ = h.Led(ctx)
		_ = h.Spell(ctx)
	}
	return key, err
}
