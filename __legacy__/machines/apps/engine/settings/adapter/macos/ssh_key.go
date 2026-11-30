package macos

import (
	"context"
	"path"
	"slices"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

const (
	sshKey         = "~/.ssh/id_ed25519"
	sshConfig      = "~/.ssh/config"
	sshKeyStanza   = "\nHost *\n  AddKeysToAgent yes\n  UseKeychain yes\n  IdentityFile ~/.ssh/id_ed25519\n"
	keychainStanza = "the Keychain stanza"
)

func (m *Mac) observeSSHKey(_ context.Context, want []settings.KeyValue) settings.Observation {
	now := m.sshKeyValues()
	o := judged(now, want, sshKey, sshConfig+" has no Keychain stanza")
	if now[0].Value != "present" {
		o.State, o.Detail = catalog.StateAbsent, ""
	}
	return o
}

func (m *Mac) sshKeyValues() []settings.KeyValue {
	text, _ := m.files.ReadFile(m.home(sshConfig))
	stanza := "none"
	if strings.Contains(string(text), "AddKeysToAgent yes") {
		stanza = keychainStanza
	}
	return []settings.KeyValue{{Key: sshKey, Value: presence(m.exists(m.home(sshKey)))}, {Key: sshConfig, Value: stanza}}
}

// invariant: the stanza is added under the one lock every writer of
// ~/.ssh/config takes, and the file is replaced whole (local.Rewrite): a
// write that fails leaves the owner's file as it was, and no machine's
// block written at the same instant is dropped.
func (m *Mac) addStanza(ctx context.Context) (bool, error) {
	if err := m.files.MkdirAll(path.Dir(m.o.SSHLock), 0o700); err != nil {
		return false, err
	}
	added := false
	release, err := local.ExclusiveTransient(ctx, m.o.SSHLock)
	if err != nil {
		return false, err
	}
	defer release()
	err = local.Rewrite(m.files, m.home(sshConfig), 0o600, func(existing []byte) ([]byte, bool, error) {
		if strings.Contains(string(existing), "AddKeysToAgent yes") {
			return nil, false, nil
		}
		added = true
		return slices.Concat(existing, []byte(sshKeyStanza)), true, nil
	})
	if err != nil {
		return false, err
	}
	return added, nil
}

func (m *Mac) applySSHKey(ctx context.Context) (settings.Change, error) {
	person, err := m.o.Identity.Get()
	if err != nil {
		return settings.Change{}, err
	}
	dir, key := m.home("~/.ssh"), m.home(sshKey)
	if fault := m.files.MkdirAll(dir, 0o700); fault != nil {
		return settings.Change{}, fault
	}
	change := settings.Change{Before: m.sshKeyValues()}
	if m.exists(key) {
		change.Steps = append(change.Steps, done("ssh key", "already exists"))
	} else {
		if fault := local.Attach(ctx, m.run, local.Command("ssh-keygen", "-t", "ed25519", "-C", person.Email(), "-f", key)); fault != nil {
			return change, fault
		}
		change.Steps = append(change.Steps, done("ssh key", "generated"))
	}
	added, err := m.addStanza(ctx)
	if err != nil {
		return change, err
	}
	if added {
		change.Steps = append(change.Steps, done(sshConfig, "keychain stanza added"))
	} else {
		change.Steps = append(change.Steps, done(sshConfig, "already configured"))
	}
	if fault := local.Attach(ctx, m.run, local.Command("ssh-add", "--apple-use-keychain", key)); fault != nil {
		return change, fault
	}
	change.Steps = append(change.Steps, done("ssh-add", "passphrase kept in the Keychain"))
	pub, err := m.files.ReadFile(key + ".pub")
	if err != nil {
		return change, err
	}
	change.After = []settings.KeyValue{{Key: "public key", Value: strings.TrimSpace(string(pub))}}
	change.Steps = append(change.Steps, next("next", "add the public key at "+catalog.GitHubSSHKeys))
	return change, nil
}
