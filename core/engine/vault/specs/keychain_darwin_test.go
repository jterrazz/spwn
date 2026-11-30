package specs_test

import (
	"context"
	"flag"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/system"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/engine/vault"
	"spwn.sh/core/engine/vault/specs/contracttest"
	"spwn.sh/core/kernel/secret"
)

// value: whether the proofs of a real keychain run: only in a throwaway macOS guest, never on the owner's Mac, each on
// a keychain file it makes for itself and deletes after.
var realKeychain = flag.Bool("keychain", false, "run the vault's proofs on a real keychain file this test makes and deletes, in a throwaway macOS guest only")

// value: a keychain file of this Mac made for one proof, reached by the system's own `security` through the one door.
type made struct {
	programs contract.Runner
	path     string
}

func (m made) security(t *testing.T, input string, args ...string) contract.Ran {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	ran, err := m.programs.Run(ctx, contract.Command{Program: "/usr/bin/security", Args: args, Env: []string{}, Input: secret.Hold("laid", []byte(input))})
	if err != nil {
		t.Fatal(err)
	}
	return ran
}

func (m made) Lay(t *testing.T, service, item string, value []byte) {
	if ran := m.security(t, "add-generic-password -U -s "+service+" -a "+item+" -w \""+string(value)+"\" \""+m.path+"\"\n", "-i"); ran.Exit != 0 {
		t.Fatalf("laying %s: %+v", service, ran)
	}
}

func (m made) Holds(t *testing.T, service, item string) ([]byte, bool) {
	ran := m.security(t, "", "find-generic-password", "-s", service, "-a", item, "-w", m.path)
	return []byte(strings.TrimSuffix(ran.Output, "\n")), ran.Exit == 0
}

func (m made) Lock(t *testing.T) {
	if ran := m.security(t, "", "lock-keychain", m.path); ran.Exit != 0 {
		t.Fatalf("locking: %+v", ran)
	}
}

func (m made) Unlock(t *testing.T) {
	if ran := m.security(t, "unlock-keychain -p throwaway \""+m.path+"\"\n", "-i"); ran.Exit != 0 {
		t.Fatalf("unlocking: %+v", ran)
	}
}

// invariant: the keychain the vault keeps in passes the suite on a real keychain file of macOS, made for each case
// with a throwaway password, never added to the search list, and deleted after, so the login keychain, the Secure
// Enclave and every item of the released Spwn are never reached.
func TestTheRealKeychainKeepsAsTheContractSays(t *testing.T) {
	if !*realKeychain {
		t.Skip("a real keychain is reached only with -keychain, in a throwaway macOS guest")
	}
	programs := system.Programs()
	contracttest.Keychain(t, func(t *testing.T) (vault.Keychain, contracttest.Ground) {
		keys := made{programs: programs, path: filepath.Join(t.TempDir(), "vault.keychain-db")}
		if ran := keys.security(t, "create-keychain -p throwaway \""+keys.path+"\"\n", "-i"); ran.Exit != 0 {
			t.Fatalf("making the keychain: %+v", ran)
		}
		t.Cleanup(func() { keys.security(t, "", "delete-keychain", keys.path) })
		if ran := keys.security(t, "", "set-keychain-settings", keys.path); ran.Exit != 0 {
			t.Fatalf("keeping it unlocked: %+v", ran)
		}
		return vault.KeychainFile(programs, keys.path), keys
	})
}

// invariant: the sheet asked from a session with no owner at its screen, as a test in a guest is, answers that no
// owner is here, never that one accepted.
func TestTheRealSheetWithNoOwnerAtTheScreenAcceptsNothing(t *testing.T) {
	if !*realKeychain {
		t.Skip("the real sheet is asked only with -keychain, in a throwaway macOS guest")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	if got := vault.Sheet(system.Programs()).Ask(ctx, "give build the use of the secret probe"); got == vault.Accepted {
		t.Error("the sheet accepted with no owner at the screen")
	}
}
