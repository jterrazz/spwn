package specs_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts"
	"spwn.sh/specs/systems"
)

// value: each kind of account the store offers a sign-in to, with where its program keeps its token in the home, the
// line that keeps it there, and a recognisable secret of each shape its service has issued: its prefixed token, a
// classic one of 40 hex digits, a UUID, and a bare run of 32 hex digits. What a story plants.
var kinds = []struct {
	provider string
	keeps    string
	line     func(token string) string
	tokens   []string
}{
	{"gh", ".config/gh/hosts.yml", func(token string) string {
		return "github.com:\n    users:\n        ada:\n            oauth_token: " + token + "\n    git_protocol: https\n    oauth_token: " + token + "\n    user: ada\n"
	}, []string{"gho_PLANTED-SECRET-of-the-gh-story-7f3a9c", "7f3a9c0e8d7b6a4f3e2d1c0b9a8f7e6d5c7f3a9c", "7f3a9c00-1111-4222-8333-7f3a9c7f3a9c", "7f3a9cdeadbeef00112233445566778f"}},
	{"npm", ".npmrc", func(token string) string { return "//registry.npmjs.org/:_authToken=" + token + "\n" },
		[]string{"npm_PLANTED-SECRET-of-the-npm-story-7f3a9c", "7f3a9c1e8d7b6a4f3e2d1c0b9a8f7e6d5c7f3a9c", "7f3a9c11-2222-4333-8444-7f3a9c7f3a9c", "7f3a9cfeedface00112233445566778f"}},
}

// value: a machine of each fake system, its home holding the planted token of one kind, which its service takes as
// the account named, or refuses when none is.
func planted(t *testing.T, keeps, line, token, account string) []*extensiontest.Machine {
	t.Helper()
	var machines []*extensiontest.Machine
	for _, system := range systems.All() {
		system.Ground.Files[system.Ground.Home+"/"+keeps] = line
		if account != "" {
			system.Ground.Signed = map[string]string{token: account}
		}
		machines = append(machines, extensiontest.NewMachine("dev", accounts.Extension()).On(system))
	}
	return machines
}

// invariant: what a machine answers, as every face is handed it: the command's document and its refusal, the page
// folded from the answer, the check's findings, and every command the machine was asked to run.
func everything(t *testing.T, dev *extensiontest.Machine) string {
	t.Helper()
	e := accounts.Extension()
	exit, answered, refused := dev.Command("accounts", "list", "--on", "dev")
	said := []string{answered, refused}
	if exit == 0 {
		document, err := e.Pages[0].Blocks(json.RawMessage(answered))
		if err != nil {
			t.Fatalf("the page refused the answer: %v", err)
		}
		drawn, err := json.Marshal(document)
		if err != nil {
			t.Fatal(err)
		}
		said = append(said, string(drawn))
	}
	findings, err := e.Checks[0].Read(context.Background(), dev)
	if err != nil {
		said = append(said, err.Error())
	}
	for _, finding := range findings {
		said = append(said, finding.Says, finding.Repair)
	}
	steps, err := e.Keys[0].Plan(context.Background(), dev, json.RawMessage(`["gh","npm"]`))
	if err != nil {
		said = append(said, err.Error())
	}
	for _, step := range steps {
		said = append(said, step.Does(), strings.Join(step.Run(), " "))
	}
	return strings.Join(append(said, dev.Ran...), "\n")
}

// invariant: for each kind of account, a token planted in the file its program keeps it in, taken by its service,
// refused by it, or printed by it in the place of an account, reaches no answer, no page, no finding, no plan and no
// command line: Accounts says who is signed in, where, and whether the sign-in still works, and nothing else.
func TestATokenOfEachKindOfAccountAppearsNowhere(t *testing.T) {
	for _, kind := range kinds {
		for _, token := range kind.tokens {
			for _, sign := range []struct {
				name    string
				account string
			}{
				{"taken", "ada"},
				{"refused", ""},
				{"printed as its account", token},
			} {
				for _, dev := range planted(t, kind.keeps, kind.line(token), token, sign.account) {
					said := everything(t, dev)
					if strings.Contains(said, token) || strings.Contains(said, "PLANTED") || strings.Contains(said, "7f3a9c") {
						t.Errorf("%s, a token %s shaped %q: the planted secret reached what the machine answered:\n%s", kind.provider, sign.name, token, said)
					}
				}
			}
		}
	}
}

// invariant: a token its service takes signs its machine in as the account it is taken as; one it refuses is a
// sign-in that no longer works, a finding with its repair; one that prints itself where an account goes is signed in
// with the account withheld.
func TestEachKindOfAccountSaysWhoIsSignedInAndWhetherItStillWorks(t *testing.T) {
	for _, kind := range kinds {
		token := kind.tokens[0]
		for _, sign := range []struct {
			name, account, state, who string
		}{
			{"taken", "ada@example.com", "signed-in", "a…@example.com"},
			{"refused", "", "expired", ""},
			{"printed as its account", token, "signed-in", ""},
		} {
			for _, dev := range planted(t, kind.keeps, kind.line(token), token, sign.account) {
				exit, answered, refused := dev.Command("accounts", "list", "--on", "dev")
				var listed struct {
					Machine string `json:"machine"`
					SignIns []struct {
						Provider string `json:"provider"`
						State    string `json:"state"`
						Who      string `json:"who"`
					} `json:"signins"`
				}
				if exit != 0 || json.Unmarshal([]byte(answered), &listed) != nil {
					t.Fatalf("%s, a token %s: exit %d, %q, %q", kind.provider, sign.name, exit, answered, refused)
				}
				for _, account := range listed.SignIns {
					want := struct{ state, who string }{"signed-out", ""}
					if account.Provider == kind.provider {
						want = struct{ state, who string }{sign.state, sign.who}
					}
					if listed.Machine != "dev" || account.State != want.state || account.Who != want.who {
						t.Errorf("%s, a token %s: %s on %s is %s as %q, want %s as %q", kind.provider, sign.name, account.Provider, listed.Machine, account.State, account.Who, want.state, want.who)
					}
				}
			}
		}
	}
}

// invariant: the machine of a sign-in is drawn as the core draws every machine, since its record names neither its
// kind nor whether it runs inside another: never as a Mac it may not be.
func TestThePageDrawsTheMachineAsTheCoreDrawsIt(t *testing.T) {
	for _, dev := range planted(t, kinds[0].keeps, kinds[0].line(kinds[0].tokens[0]), kinds[0].tokens[0], "ada") {
		_, answered, _ := dev.Command("accounts", "list", "--on", "dev")
		document, err := accounts.Extension().Pages[0].Blocks(json.RawMessage(answered))
		if err != nil {
			t.Fatal(err)
		}
		drawn, _ := json.Marshal(document)
		if machine := `{"kind":"named","label":"dev","mark":"machine","nested":false}`; !strings.Contains(string(drawn), machine) || strings.Contains(string(drawn), `"mark":"mac"`) {
			t.Errorf("the machine is not drawn as %s:\n%s", machine, drawn)
		}
	}
}

// invariant: a sign-in that no longer works is a finding with the command that repairs it, on each system; a
// signed-out provider is not one.
func TestTheCheckFindsASignInThatExpired(t *testing.T) {
	for _, kind := range kinds {
		for _, old := range planted(t, kind.keeps, kind.line("a-token-its-service-refuses"), "a-token-its-service-refuses", "") {
			findings, err := accounts.Extension().Checks[0].Read(context.Background(), old)
			label := map[string]string{"gh": "GitHub", "npm": "npm"}[kind.provider]
			want := extension.Finding{Says: "the sign-in to " + label + " has expired", Repair: "run `accounts sign-in dev " + kind.provider + "`"}
			if err != nil || len(findings) != 1 || findings[0] != want {
				t.Errorf("%s: got %+v, %v", kind.provider, findings, err)
			}
		}
	}
}
