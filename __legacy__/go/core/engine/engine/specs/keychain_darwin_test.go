package specs_test

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/replaced"
	doors "spwn.sh/core/engine/system"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/vault"
	"spwn.sh/core/engine/vault/specs/contracttest"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/secret"
)

// value: the login keychain of a home of the proof, reached by the system's own `security` through the one door.
type login struct {
	programs system.Runner
	path     string
}

func (l login) security(t *testing.T, input string, args ...string) system.Ran {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	ran, err := l.programs.Run(ctx, system.Command{Program: "/usr/bin/security", Args: args, Env: []string{}, Input: secret.Hold("laid", []byte(input))})
	if err != nil {
		t.Fatal(err)
	}
	return ran
}

func (l login) Lay(t *testing.T, service, item string, value []byte) {
	if ran := l.security(t, "add-generic-password -U -s "+service+" -a "+item+" -w \""+string(value)+"\" \""+l.path+"\"\n", "-i"); ran.Exit != 0 {
		t.Fatalf("laying %s: exit %d, %s", service, ran.Exit, ran.Errors)
	}
}

func (l login) Holds(t *testing.T, service, item string) ([]byte, bool) {
	ran := l.security(t, "", "find-generic-password", "-s", service, "-a", item, "-w", l.path)
	return []byte(ran.Output[:max(len(ran.Output)-1, 0)]), ran.Exit == 0
}

func (l login) Lock(t *testing.T) {
	if ran := l.security(t, "", "lock-keychain", l.path); ran.Exit != 0 {
		t.Fatalf("locking: exit %d, %s", ran.Exit, ran.Errors)
	}
}

func (l login) Unlock(t *testing.T) {
	if ran := l.security(t, "unlock-keychain -p throwaway \""+l.path+"\"\n", "-i"); ran.Exit != 0 {
		t.Fatalf("unlocking: exit %d, %s", ran.Exit, ran.Errors)
	}
}

// invariant: the keychain the engine opens on a Mac passes the vault's suite on a real keychain of macOS: a keychain
// file beside the place of the login keychain in a home of the proof where the released Spwn runs, made for each case
// with a throwaway password, never added to the search list, and deleted after, beside items of the released Spwn's
// service and of neighbours that stay whole. Its name is not `login.keychain-db`, which macOS unlocks with the
// account's password alone (macOS 26, measured). The owner's login keychain, the Secure Enclave and Touch ID are never
// reached.
func TestTheLoginKeychainOfAHomeKeepsAsTheVaultsContractSays(t *testing.T) {
	programs := doors.Programs()
	contracttest.Keychain(t, []string{replaced.KeychainService, "sh.spwn", "sh.spwn.next.other"}, func(t *testing.T) (vault.Keychain, contracttest.Ground) {
		home := replaced.Home(t)
		path := filepath.Join(filepath.Dir(configuration.LoginKeychain(func(name string) (string, bool) { return home, name == "HOME" })), "proof.keychain-db")
		folder, err := doors.Folder(home)
		if err != nil {
			t.Fatal(err)
		}
		if err := folder.Make(context.Background(), "Library/Keychains"); err != nil {
			t.Fatal(err)
		}
		keys := login{programs: programs, path: path}
		if ran := keys.security(t, "create-keychain -p throwaway \""+path+"\"\n", "-i"); ran.Exit != 0 {
			t.Fatalf("making the keychain: exit %d, %s", ran.Exit, ran.Errors)
		}
		t.Cleanup(func() { keys.security(t, "", "delete-keychain", path) })
		if ran := keys.security(t, "", "set-keychain-settings", path); ran.Exit != 0 {
			t.Fatalf("keeping it unlocked: exit %d, %s", ran.Exit, ran.Errors)
		}
		return engine.LoginOf(programs)(path), keys
	})
}
