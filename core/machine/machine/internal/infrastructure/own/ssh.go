package own

import (
	"bytes"
	"context"
	"errors"
	"path"

	systemcontract "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machine/internal/domain"
)

// value: the files Spwn keeps for the owner's own ssh, in the folder of the program's state: the door of that folder
// and its whole path, the program that carries a session, this Mac's device key's public line, and the marked block
// led first in the owner's `~/.ssh/config`, put and taken back as `core/machine/setting` writes a block.
type SSH struct {
	State   func() (systemcontract.Files, error)
	Path    string
	Program string
	Own     func(ctx context.Context) (string, error)
	Lead    func(text, body string) (string, error)
	Unlead  func(text, body string) (string, error)
}

// value: the files of Spwn's own ssh, by their names in the folder of the program's state, the agent's socket beside
// the engine's, and the owner's own configuration, by its name in his home.
const (
	sshFolder    = "ssh"
	configFile   = "ssh/config"
	includedFile = "ssh/included"
	knownFile    = "ssh/known_hosts"
	deviceFile   = "ssh/device.pub"
	AgentFile    = "agent.sock"
	hisFile      = ".ssh/config"
	most         = 1 << 20
)

// value: the whole path of Spwn's own ssh configuration, the one `machines ssh` and `machines exec` run ssh on.
func (s SSH) Config() string { return path.Join(s.Path, configFile) }

// value: the whole path of the configuration the owner's `Include` reads.
func (s SSH) included() string { return path.Join(s.Path, includedFile) }

func (s SSH) places() domain.Places {
	return domain.Places{Program: s.Program, Agent: path.Join(s.Path, AgentFile), Device: path.Join(s.Path, deviceFile), Known: path.Join(s.Path, knownFile)}
}

// invariant: Spwn's own configuration, the one its owner's `Include` reads, known hosts and device key's public file
// are written from the records alone, each machine by the host key its record pins, in a folder closed to others,
// each file 0600, and only a file whose bytes change is written. Spwn's own configuration holds a block for every
// machine pinned, so `machines ssh` and `machines exec` always dial under the pin; the one his `Include` reads holds
// none for a name his own file declares, so his own ssh keeps his settings for it. With no state folder, nothing is
// written.
func (h *Host) Spell(ctx context.Context) error {
	s := h.SSH
	if s == nil || s.State == nil {
		return nil
	}
	entries, _, err := h.Book.List(ctx)
	if err != nil {
		return err
	}
	machines := make([]domain.Reachable, 0, len(entries))
	for _, entry := range entries {
		machines = append(machines, domain.Reachable{Name: entry.Document.Name, HostKey: entry.Document.HostKey})
	}
	his, _, _, err := h.his(ctx)
	if err != nil {
		return err
	}
	undeclared := domain.Undeclared(machines, domain.Declared(his))
	device := ""
	if s.Own != nil {
		if line, err := s.Own(ctx); err == nil {
			device = line + "\n"
		}
	}
	state, err := s.State()
	if err != nil {
		return err
	}
	if err := state.Private(ctx, sshFolder); err != nil {
		return err
	}
	for name, text := range map[string]string{
		configFile:   domain.Config(machines, s.places()),
		includedFile: domain.Config(undeclared, s.places()),
		knownFile:    domain.KnownHosts(machines),
		deviceFile:   device,
	} {
		if err := rewritten(ctx, state, name, text); err != nil {
			return err
		}
	}
	return nil
}

func rewritten(ctx context.Context, files systemcontract.Files, name, text string) error {
	got, err := files.Read(ctx, name, most)
	switch {
	case absent(err):
	case err != nil:
		return err
	case bytes.Equal(got.Bytes, []byte(text)):
		return nil
	}
	return files.Write(ctx, name, []byte(text), 0o600, got.Seen)
}

// invariant: the block is led first in the owner's file, a file made when he has none, in a folder closed to others;
// a block of its marks already there, Spwn's or one he edited, is left as it is, and every byte of his stays.
func (h *Host) Led(ctx context.Context) error {
	return h.edited(ctx, func(s *SSH, text string) (string, error) { return s.Lead(text, domain.Include(s.included())) })
}

// invariant: the block is taken back only when it holds what Spwn wrote, and then its bytes alone go, so the file is
// his bytes again; a block he edited, or none, is left.
func (h *Host) Unled(ctx context.Context) error {
	return h.edited(ctx, func(s *SSH, text string) (string, error) { return s.Unlead(text, domain.Include(s.included())) })
}

func (h *Host) edited(ctx context.Context, edit func(s *SSH, text string) (string, error)) error {
	s := h.SSH
	if s == nil || s.Lead == nil || s.Unlead == nil || h.Home == nil {
		return nil
	}
	text, seen, home, err := h.his(ctx)
	if err != nil {
		return err
	}
	changed, err := edit(s, text)
	if err != nil || changed == text {
		return err
	}
	if !seen.There {
		if err := home.Files.Private(ctx, path.Dir(hisFile)); err != nil {
			return err
		}
	}
	return home.Files.Write(ctx, hisFile, []byte(changed), 0o600, seen)
}

func (h *Host) his(ctx context.Context) (string, systemcontract.Seen, Home, error) {
	if h.Home == nil {
		return "", systemcontract.Seen{}, Home{}, nil
	}
	home, err := h.Home(ctx)
	if err != nil {
		return "", systemcontract.Seen{}, Home{}, err
	}
	got, err := home.Files.Read(ctx, hisFile, most)
	switch {
	case absent(err):
		return "", systemcontract.Seen{}, home, nil
	case err != nil:
		return "", systemcontract.Seen{}, home, err
	}
	return string(got.Bytes), got.Seen, home, nil
}

// value: whether a host key, its line `ssh-ed25519` then its key, is the one pinned in the record of a machine of
// this Mac.
func (h *Host) PinnedKey(ctx context.Context, line string) bool {
	if !hostKey.MatchString(line) {
		return false
	}
	entries, _, err := h.Book.List(ctx)
	if err != nil {
		return false
	}
	for _, entry := range entries {
		if entry.Document.HostKey == line {
			return true
		}
	}
	return false
}

// value: the address a machine runs at now, as its hypervisor says it.
func (h *Host) Address(ctx context.Context, name string) (string, error) {
	opened, err := h.Open(ctx)
	if err != nil {
		return "", err
	}
	address, err := opened.Located(ctx, name)
	if err == nil && address == "" {
		return "", errors.New("no address of it was found")
	}
	return address, err
}

// value: whether the door said the name is not there, the file or a folder on its way.
func absent(err error) bool {
	var refused *failure.Error
	return errors.As(err, &refused) && (refused.Mode.Code == systemcontract.NoFile.Code || refused.Mode.Code == systemcontract.NoFolder.Code)
}
