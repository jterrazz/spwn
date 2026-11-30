package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/permissions"
	"spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

const pane = "x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork"

// value: what a window tells the engine, as a proof says it: a word per permission, or a failure.
type told struct {
	words map[string]string
	err   error
}

func (t told) Told(context.Context) (map[string]string, error) { return t.words, t.err }

// value: a Mac whose `open` answers as a proof says, behind the door of the system port.
func mac(exit int) *fake.Runner {
	return &fake.Runner{Programs: map[string]fake.Program{"/usr/bin/open": {Exits: exit, Fails: "LSOpenURLsWithRole() failed"}}}
}

func run(t *testing.T, calls []call.Handler, args ...string) (int, string, string) {
	t.Helper()
	exit, answered, refused := command.Program{Name: "spwn", Calls: calls}.Told(context.Background(), args)
	return int(exit), answered, refused
}

func states(t *testing.T, answered string) map[string]string {
	t.Helper()
	var listed struct {
		Permissions []struct {
			Name, State, Unread string
		}
	}
	if err := json.Unmarshal([]byte(answered), &listed); err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	for _, p := range listed.Permissions {
		got[p.Name] = p.State
		if (p.State == "not-read") != (p.Unread != "") {
			t.Errorf("%s reads %q with the reason %q", p.Name, p.State, p.Unread)
		}
	}
	return got
}

// invariant: the program asks its Mac the reference's three, each with its reason and its place, and with nothing
// told, every one reads not read and says why; the list runs no program of the Mac.
func TestTheListSaysTheReferencesThreeAndNothingTellsReadsNotRead(t *testing.T) {
	door := mac(0)
	exit, answered, refused := run(t, permissions.Compose(door), "permissions", "list")
	want := `{"permissions":[` +
		`{"name":"local-network","reason":"Spwn reaches the VMs it runs on this Mac and your Macs nearby.","required":true,"place":"Privacy & Security, Local Network","state":"not-read","unread":"macOS says it to no app before it asks you, so nothing reads it: give it in Privacy & Security, Local Network"},` +
		`{"name":"open-at-login","reason":"Spwn opens when you log in, in the menu bar.","required":false,"place":"General, Login Items","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet"},` +
		`{"name":"notifications","reason":"Spwn tells you when a long act ends or needs you.","required":false,"place":"Notifications","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet"}]}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %s\n     want %s\n refused %q", exit, answered, want, refused)
	}
	if asked := door.Asked(); len(asked) != 0 {
		t.Errorf("the list ran %+v", asked)
	}
}

// invariant: a state is only what was told in one of the three words, of a permission the window reads: a word that
// is none of them, an empty one, a tell that failed, and any word told of Local Network, which no process reads
// before it asks, each read not read. No path leads to granted but `granted` told of a permission the window reads.
func TestAnUnknownIsNeverGranted(t *testing.T) {
	for _, c := range []struct {
		does string
		told told
		want map[string]string
	}{
		{"a window that says nothing", told{}, map[string]string{"local-network": "not-read", "open-at-login": "not-read", "notifications": "not-read"}},
		{"a window that fails", told{words: map[string]string{"open-at-login": "granted"}, err: errors.New("closed")}, map[string]string{"local-network": "not-read", "open-at-login": "not-read", "notifications": "not-read"}},
		{"words that are none of the three", told{words: map[string]string{"open-at-login": "approved", "notifications": "true"}}, map[string]string{"local-network": "not-read", "open-at-login": "not-read", "notifications": "not-read"}},
		{"an empty word", told{words: map[string]string{"open-at-login": ""}}, map[string]string{"local-network": "not-read", "open-at-login": "not-read", "notifications": "not-read"}},
		{"Local Network told granted", told{words: map[string]string{"local-network": "granted"}}, map[string]string{"local-network": "not-read", "open-at-login": "not-read", "notifications": "not-read"}},
		{"the window's own words", told{words: map[string]string{"open-at-login": "granted", "notifications": "missing"}}, map[string]string{"local-network": "not-read", "open-at-login": "granted", "notifications": "missing"}},
	} {
		exit, answered, refused := run(t, permissions.Over(mac(0), c.told), "permissions", "list")
		if exit != 0 || refused != "" {
			t.Fatalf("%s: exit %d, %q", c.does, exit, refused)
		}
		if got := states(t, answered); !equal(got, c.want) {
			t.Errorf("%s: %v, want %v", c.does, got, c.want)
		}
	}
}

func equal(a, b map[string]string) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}

// invariant: every declared outcome of asking, once: asking opens the pane where the owner gives it, by the one fixed
// path of `open`, and runs nothing else; a name the program does not ask, a plugin's word among them, is refused;
// one told granted is refused; settings that do not open fail in their own words.
func TestEveryDeclaredOutcomeOfAsking(t *testing.T) {
	granted := told{words: map[string]string{"notifications": "granted"}}
	for _, c := range []struct {
		does     string
		door     *fake.Runner
		told     told
		args     []string
		exit     int
		answered string
		refused  string
		ran      []string
	}{
		{"asking opens the pane", mac(0), told{}, []string{"permissions", "ask", "local-network"}, 0,
			`{"permission":"local-network","says":"System Settings is open on Privacy & Security, Local Network: give it to Spwn Next there"}` + "\n", "", []string{"/usr/bin/open " + pane}},
		{"a permission that is none", mac(0), told{}, []string{"permissions", "ask", "microphone"}, 2, "", "permissions.no-permission: microphone", nil},
		{"a plugin's permission is never the program's", mac(0), told{}, []string{"permissions", "ask", "accessibility"}, 2, "", "permissions.no-permission: accessibility", nil},
		{"a permission told granted", mac(0), granted, []string{"permissions", "ask", "notifications"}, 2, "", "permissions.already-granted: notifications", nil},
		{"settings that do not open", mac(1), told{}, []string{"permissions", "ask", "local-network"}, 1, "", "permissions.not-opened: Privacy & Security, Local Network: LSOpenURLsWithRole() failed", []string{"/usr/bin/open " + pane}},
	} {
		exit, answered, refused := run(t, permissions.Over(c.door, c.told), c.args...)
		if exit != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s: exit %d\n answered %q\n     want %q\n refused %q\n    want %q", c.does, exit, answered, c.answered, refused, c.refused)
		}
		var ran []string
		for _, asked := range c.door.Asked() {
			ran = append(ran, strings.Join(append([]string{asked.Program}, asked.Args...), " "))
		}
		if !slices.Equal(ran, c.ran) {
			t.Errorf("%s: ran %q, want %q", c.does, ran, c.ran)
		}
	}
}

// invariant: the two lists never share a word: no permission the program asks of its Mac is a word a plugin's
// manifest may need in its machine, read from the schema the manifest is held to.
func TestTheTwoListsNeverShareAWord(t *testing.T) {
	data, err := os.ReadFile("../../../plugin/manifest.schema.json")
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Properties struct {
			Permissions struct {
				Items struct {
					Enum []string `json:"enum"`
				} `json:"items"`
			} `json:"permissions"`
		} `json:"properties"`
	}
	if err := json.Unmarshal(data, &manifest); err != nil {
		t.Fatal(err)
	}
	plugin := manifest.Properties.Permissions.Items.Enum
	if len(plugin) == 0 {
		t.Fatal("the manifest names no permission a plugin needs")
	}
	_, answered, _ := run(t, permissions.Compose(mac(0)), "permissions", "list")
	for name := range states(t, answered) {
		for _, word := range plugin {
			if name == word || strings.Contains(name, word) || strings.Contains(word, name) {
				t.Errorf("the program asks %q of its Mac, and a plugin may need %q", name, word)
			}
		}
	}
}

// invariant: a door that cannot run `open` is a failure to open, never a permission asked.
func TestADoorThatCannotRunOpenIsNotOpened(t *testing.T) {
	empty := &fake.Runner{Programs: map[string]fake.Program{}}
	exit, _, refused := run(t, permissions.Over(empty, told{}), "permissions", "ask", "open-at-login")
	if exit != 1 || !strings.HasPrefix(refused, "permissions.not-opened: General, Login Items: ") {
		t.Errorf("exit %d, %q", exit, refused)
	}
}
