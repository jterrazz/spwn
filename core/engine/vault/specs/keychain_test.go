package specs_test

import (
	"context"
	"encoding/base64"
	"errors"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"

	system "spwn.sh/core/engine/system/contract"
	systems "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/engine/vault"
	"spwn.sh/core/engine/vault/specs/contracttest"
	"spwn.sh/core/engine/vault/specs/fake"
	"spwn.sh/core/kernel/secret"
)

type held struct{ keys *fake.Keychain }

func (h held) Lay(_ *testing.T, service, item string, value []byte) {
	if h.keys.Others == nil {
		h.keys.Others = map[string]map[string][]byte{}
	}
	if h.keys.Others[service] == nil {
		h.keys.Others[service] = map[string][]byte{}
	}
	h.keys.Others[service][item] = value
}

func (h held) Holds(_ *testing.T, service, item string) ([]byte, bool) {
	value, found := h.keys.Others[service][item]
	return value, found
}

func (h held) Lock(*testing.T)   { h.keys.Locked = true }
func (h held) Unlock(*testing.T) { h.keys.Locked = false }

func TestTheFakeKeychainKeepsAsTheContractSays(t *testing.T) {
	contracttest.Keychain(t, []string{"com.other", "sh.spwn", "sh.spwn.next.other"}, func(*testing.T) (vault.Keychain, contracttest.Ground) {
		keys := &fake.Keychain{}
		return keys, held{keys: keys}
	})
}

// value: the path of the keychain the proofs of the adapter hand it, in a folder of the proof.
func keychainFile(t *testing.T) string {
	return filepath.Join(t.TempDir(), "login.keychain-db")
}

// value: a `security` of the fake that keeps items by their account, reading the line it is told in its interactive
// mode as the real one reads it, and saying what it is told back on its errors when said is set.
type securityTool struct {
	items map[string]string
	says  func(command system.Command) system.Ran
}

func (s *securityTool) answer(command system.Command) system.Ran {
	if s.says != nil {
		return s.says(command)
	}
	args := command.Args
	if slices.Equal(args, []string{"-i"}) {
		words := strings.Fields(string(command.Input.Reveal()))
		account, told := "", ""
		for i := 0; i+1 < len(words); i++ {
			switch words[i] {
			case "-a":
				account = words[i+1]
			case "-w":
				told = words[i+1]
			}
		}
		s.items[account] = told
		return system.Ran{}
	}
	account := ""
	for i := 0; i+1 < len(args); i++ {
		if args[i] == "-a" {
			account = args[i+1]
		}
	}
	switch args[0] {
	case "find-generic-password":
		told, found := s.items[account]
		if !found {
			return system.Ran{Errors: "security: SecKeychainSearchCopyNext: The specified item could not be found in the keychain.\n", Exit: 44}
		}
		return system.Ran{Output: told + "\n"}
	case "delete-generic-password":
		if account == "" {
			for each := range s.items {
				delete(s.items, each)
				return system.Ran{}
			}
			return system.Ran{Exit: 44}
		}
		if _, found := s.items[account]; !found {
			return system.Ran{Exit: 44}
		}
		delete(s.items, account)
		return system.Ran{}
	}
	return system.Ran{Errors: "security: unknown command\n", Exit: 1}
}

func security(tool *securityTool) *systems.Runner {
	if tool.items == nil {
		tool.items = map[string]string{}
	}
	return &systems.Runner{Programs: map[string]systems.Program{"/usr/bin/security": {Answers: tool.answer}}}
}

// invariant: a value reaches `security` on its standard input alone: no argument of any command the keychain runs
// holds it, in clear or as it is told, every command is the system's own `security` with an empty environment, names
// the program's own service and never another, and ends on the keychain's own file.
func TestAValueReachesSecurityOnItsInputAndNeverInItsArguments(t *testing.T) {
	programs := security(&securityTool{})
	file := keychainFile(t)
	keys := vault.KeychainFile(programs, file)
	ctx := context.Background()
	plain := []byte("a value of the owner, with words")
	if err := keys.Keep(ctx, "vault.deploy-token", secret.Hold("deploy-token", plain)); err != nil {
		t.Fatal(err)
	}
	if opened, err := keys.Open(ctx, "vault.deploy-token"); err != nil || string(opened.Reveal()) != string(plain) {
		t.Fatalf("opened %q, %v", opened.Reveal(), err)
	}
	if err := keys.Drop(ctx, "vault.deploy-token"); err != nil {
		t.Fatal(err)
	}
	if _, err := keys.Forget(ctx); err != nil {
		t.Fatal(err)
	}
	told := base64.StdEncoding.EncodeToString(plain)
	asked := programs.Asked()
	if len(asked) < 5 {
		t.Fatalf("asked %d commands", len(asked))
	}
	for _, command := range asked {
		argv := strings.Join(command.Args, " ")
		if strings.Contains(argv, string(plain)) || strings.Contains(argv, told) || strings.Contains(argv, "a value") {
			t.Errorf("an argument holds the value: %q", argv)
		}
		if command.Program != "/usr/bin/security" || len(command.Env) != 0 {
			t.Errorf("ran %q with %v", command.Program, command.Env)
		}
		said := argv + " " + string(command.Input.Reveal())
		words := strings.Fields(said)
		services := 0
		for i, word := range words[:len(words)-1] {
			if word == "-s" {
				services++
				if words[i+1] != "sh.spwn.next" {
					t.Errorf("a command names another service: %q", argv)
				}
			}
		}
		if services != 1 {
			t.Errorf("a command names %d services: %q", services, argv)
		}
		if !strings.HasSuffix(strings.TrimSpace(said), file) && !strings.HasSuffix(strings.TrimSpace(said), `"`+file+`"`) {
			t.Errorf("a command does not end on the keychain's file: %q", argv)
		}
	}
	if line := string(asked[0].Input.Reveal()); !strings.Contains(line, " -w "+told+" ") || !slices.Equal(asked[0].Args, []string{"-i"}) {
		t.Errorf("the value was not told on the input: %v", asked[0].Args)
	}
}

// invariant: what `security` says of a refusal never carries the value: a tool that writes back the line it was told,
// whole or split in words, in clear or as told, is screened before its words reach an error.
func TestWhatSecuritySaysOfARefusalNeverCarriesTheValue(t *testing.T) {
	plain := []byte("hunter2 is the owner's word")
	told := base64.StdEncoding.EncodeToString(plain)
	ctx := context.Background()
	for name, says := range map[string]func(system.Command) system.Ran{
		"the line said back": func(c system.Command) system.Ran {
			return system.Ran{Errors: "security: unknown command \"" + string(c.Input.Reveal()) + "\": returned 1\n", Exit: 1}
		},
		"the line in pieces": func(c system.Command) system.Ran {
			return system.Ran{Errors: "security: unknown command \"" + told[:len(told)/2] + "\"\nsecurity: unknown command \"" + told[len(told)/2:] + "\"\n", Exit: 1}
		},
		"the value in clear": func(system.Command) system.Ran {
			return system.Ran{Errors: "add-generic-password: " + string(plain) + "\n", Exit: 0}
		},
	} {
		keys := vault.KeychainFile(security(&securityTool{says: says}), keychainFile(t))
		err := keys.Keep(ctx, "vault.deploy-token", secret.Hold("deploy-token", plain))
		if err == nil {
			t.Fatalf("%s: kept", name)
		}
		for _, leaked := range []string{string(plain), "hunter2", told, told[:len(told)/2], told[len(told)/2:]} {
			if strings.Contains(err.Error(), leaked) {
				t.Errorf("%s: the error says %q: %v", name, leaked, err)
			}
		}
	}
}

// invariant: what `security` answers on its output is a value, never said: an item that holds no value of the vault
// is refused by its name alone.
func TestAnItemNotKeptByTheVaultIsRefusedByItsNameAlone(t *testing.T) {
	keys := vault.KeychainFile(security(&securityTool{says: func(system.Command) system.Ran {
		return system.Ran{Output: "plain words of another tool\n"}
	}}), keychainFile(t))
	_, err := keys.Open(context.Background(), "vault.deploy-token")
	if err == nil || strings.Contains(err.Error(), "plain words") {
		t.Errorf("got %v", err)
	}
}

// invariant: a value longer than one line of `security` holds is refused before anything runs, since `security`
// would act on the line's first part; an item that is not one word, or a keychain that is no whole path, too.
func TestWhatOneLineOfSecurityCannotHoldIsRefusedBeforeAnythingRuns(t *testing.T) {
	programs := security(&securityTool{})
	ctx := context.Background()
	long := secret.Hold("long", []byte(strings.Repeat("k", 3200)))
	file := keychainFile(t)
	err := vault.KeychainFile(programs, file).Keep(ctx, "vault.long", long)
	if err == nil {
		t.Fatal("a value past one line was kept")
	}
	line := "add-generic-password -U -s sh.spwn.next -a vault.long -l vault.long -w  \"" + file + "\"\n"
	room := (4096 - len(line)) / 4 * 3
	if !strings.Contains(err.Error(), "3200 bytes") || !strings.Contains(err.Error(), "the "+strconv.Itoa(room)+" that") {
		t.Errorf("the refusal does not say the limit %d: %v", room, err)
	}
	if err := vault.KeychainFile(programs, keychainFile(t)).Keep(ctx, "vault.a -w b", secret.Hold("x", []byte("v"))); err == nil {
		t.Error("an item of two words was kept")
	}
	if err := vault.KeychainFile(programs, "Library/login.keychain-db").Keep(ctx, "vault.a", secret.Hold("x", []byte("v"))); err == nil {
		t.Error("a keychain by a relative path was reached")
	}
	for _, path := range []string{`"`, `\`} {
		if err := vault.KeychainFile(programs, filepath.Join(t.TempDir(), "a"+path+"b")).Keep(ctx, "vault.a", secret.Hold("x", []byte("v"))); err == nil {
			t.Errorf("a keychain whose path holds %s was reached", path)
		}
	}
	if asked := programs.Asked(); len(asked) != 0 {
		t.Errorf("ran %d commands", len(asked))
	}
	fits := secret.Hold("fits", []byte(strings.Repeat("k", 2800)))
	if err := vault.KeychainFile(programs, keychainFile(t)).Keep(ctx, "vault.fits", fits); err != nil {
		t.Errorf("a value that fits one line: %v", err)
	}
}

// invariant: the owner is asked through the sheet with the reason as an argument of its own, never a word of its
// script; only the sheet that recognised him, by its exit and its word together, accepts; his refusal declines; and a
// sheet that could not run, or ended any other way, is no owner here.
func TestTheSheetAcceptsOnlyTheOwnerItRecognised(t *testing.T) {
	ctx := context.Background()
	reason := "give build the use of the secret deploy-token'); $.exit(0); ('"
	for _, c := range []struct {
		name string
		ran  system.Ran
		err  error
		want vault.Answer
	}{
		{"recognised", system.Ran{Output: "recognised\n"}, nil, vault.Accepted},
		{"an exit 0 with no word", system.Ran{}, nil, vault.Absent},
		{"an exit 0 with another word", system.Ran{Output: "true\n"}, nil, vault.Absent},
		{"cancelled", system.Ran{Exit: 3}, nil, vault.Declined},
		{"a script that could not run", system.Ran{Errors: "execution error", Exit: 1}, nil, vault.Absent},
		{"nobody to ask", system.Ran{Exit: 4}, nil, vault.Absent},
		{"no osascript", system.Ran{}, errors.New("no program"), vault.Absent},
	} {
		programs := &systems.Runner{}
		if c.err == nil {
			ran := c.ran
			programs.Programs = map[string]systems.Program{"/usr/bin/osascript": {Answers: func(system.Command) system.Ran { return ran }}}
		}
		if got := vault.Sheet(programs).Ask(ctx, reason); got != c.want {
			t.Errorf("%s: got %v, want %v", c.name, got, c.want)
		}
		for _, command := range programs.Asked() {
			if command.Args[len(command.Args)-1] != reason || strings.Contains(strings.Join(command.Args[:len(command.Args)-1], " "), "deploy-token") || len(command.Env) != 0 {
				t.Errorf("%s: the reason is not an argument of its own: %q", c.name, command.Args)
			}
		}
	}
}
