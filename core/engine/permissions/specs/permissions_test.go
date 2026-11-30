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

// value: one row of the list, as the wire carries it.
type row struct {
	Name, State, Unread, Ask string
}

func rows(t *testing.T, answered string) []row {
	t.Helper()
	var listed struct {
		Permissions []row
	}
	if err := json.Unmarshal([]byte(answered), &listed); err != nil {
		t.Fatal(err)
	}
	for _, p := range listed.Permissions {
		if (p.State == "not-read") != (p.Unread != "") {
			t.Errorf("%s reads %q with the reason %q", p.Name, p.State, p.Unread)
		}
	}
	return listed.Permissions
}

func states(t *testing.T, answered string) map[string]string {
	t.Helper()
	got := map[string]string{}
	for _, p := range rows(t, answered) {
		got[p.Name] = p.State
	}
	return got
}

// invariant: the program asks its Mac the four of the Permissions page, each by the name the page shows, with its
// reason, its place and the button that asks for it; with nothing told, every one reads not read and says why, and
// the list runs no program of the Mac.
func TestTheListIsThePermissionsPageAndNothingToldReadsNotRead(t *testing.T) {
	door := mac(0)
	exit, answered, refused := run(t, permissions.Compose(door), "permissions", "list")
	want := `{"permissions":[` +
		`{"name":"Local Network","reason":"Spwn reaches the VMs it runs on this Mac and your Macs nearby.","required":true,"place":"Privacy & Security, Local Network","state":"not-read","unread":"macOS says it to no app before it asks you, so nothing reads it: give it in Privacy & Security, Local Network","ask":"Open System Settings"},` +
		`{"name":"Open at login","reason":"Spwn opens when you log in, in the menu bar.","required":false,"place":"General, Login Items","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet","ask":"Open System Settings"},` +
		`{"name":"Notifications","reason":"Spwn tells you when a long act ends or needs you.","required":false,"place":"Notifications","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet","ask":"Open System Settings"},` +
		`{"name":"Touch ID","reason":"Touch ID confirms each password or key that leaves this Mac.","required":false,"place":"Touch ID & Password","state":"not-read","unread":"the window of Spwn Next reads it, and has told the engine nothing yet","ask":"Open System Settings"}]}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %s\n     want %s\n refused %q", exit, answered, want, refused)
	}
	if asked := door.Asked(); len(asked) != 0 {
		t.Errorf("the list ran %v", fake.Words(asked))
	}
}

// invariant: each state a row can be, as the page draws it: granted asks nothing, missing and not read open System
// Settings, not asked asks; only not read carries its reason.
func TestEachStateARowCanBe(t *testing.T) {
	for _, c := range []struct {
		state string
		told  told
		named string
		ask   string
	}{
		{"granted", told{words: map[string]string{"Open at login": "granted"}}, "Open at login", ""},
		{"missing", told{words: map[string]string{"Notifications": "missing"}}, "Notifications", "Open System Settings"},
		{"not-asked", told{words: map[string]string{"Notifications": "not-asked"}}, "Notifications", "Ask"},
		{"not-read", told{}, "Touch ID", "Open System Settings"},
	} {
		_, answered, _ := run(t, permissions.Over(mac(0), c.told), "permissions", "list")
		listed := rows(t, answered)
		at := slices.IndexFunc(listed, func(r row) bool { return r.Name == c.named })
		if at < 0 {
			t.Fatalf("%s: no row %s in %s", c.state, c.named, answered)
		}
		if got := listed[at]; got.State != c.state || got.Ask != c.ask {
			t.Errorf("%s: %s reads %q and asks %q, want %q and %q", c.state, c.named, got.State, got.Ask, c.state, c.ask)
		}
	}
}

// invariant: a state is only what was told in one of the four words, of a permission the window reads: a word that
// is none of them, an empty one, a tell that failed, and any word told of Local Network, which no process reads
// before it asks, each read not read. No path leads to granted but `granted` told of a permission the window reads.
func TestAnUnknownIsNeverGranted(t *testing.T) {
	unread := map[string]string{"Local Network": "not-read", "Open at login": "not-read", "Notifications": "not-read", "Touch ID": "not-read"}
	for _, c := range []struct {
		does string
		told told
		want map[string]string
	}{
		{"a window that says nothing", told{}, unread},
		{"a window that fails", told{words: map[string]string{"Open at login": "granted"}, err: errors.New("closed")}, unread},
		{"words that are none of the four", told{words: map[string]string{"Open at login": "approved", "Notifications": "true", "Touch ID": "Not asked"}}, unread},
		{"an empty word", told{words: map[string]string{"Open at login": ""}}, unread},
		{"a permission told by another name", told{words: map[string]string{"open-at-login": "granted"}}, unread},
		{"Local Network told granted", told{words: map[string]string{"Local Network": "granted"}}, unread},
		{"Local Network told missing", told{words: map[string]string{"Local Network": "missing"}}, unread},
		{"the window's own words", told{words: map[string]string{"Open at login": "granted", "Notifications": "not-asked", "Touch ID": "missing"}},
			map[string]string{"Local Network": "not-read", "Open at login": "granted", "Notifications": "not-asked", "Touch ID": "missing"}},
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
// path of `open`, and runs nothing else, for a permission never asked as for one missing; it is named as the page
// names it, and another spelling, a name the program does not ask and a plugin's word are refused; one told granted
// is refused; settings that do not open fail in their own words.
func TestEveryDeclaredOutcomeOfAsking(t *testing.T) {
	granted := told{words: map[string]string{"Notifications": "granted"}}
	never := told{words: map[string]string{"Notifications": "not-asked"}}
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
		{"asking opens the pane", mac(0), told{}, []string{"permissions", "ask", "Local Network"}, 0,
			`{"permission":"Local Network","says":"System Settings is open on Privacy & Security, Local Network: give it to Spwn Next there"}` + "\n", "", []string{"/usr/bin/open " + pane}},
		{"a permission never asked opens its pane too", mac(0), never, []string{"permissions", "ask", "Notifications"}, 0,
			`{"permission":"Notifications","says":"System Settings is open on Notifications: give it to Spwn Next there"}` + "\n", "", []string{"/usr/bin/open x-apple.systempreferences:com.apple.Notifications-Settings.extension"}},
		{"Touch ID opens its own pane", mac(0), told{}, []string{"permissions", "ask", "Touch ID"}, 0,
			`{"permission":"Touch ID","says":"System Settings is open on Touch ID & Password: give it to Spwn Next there"}` + "\n", "", []string{"/usr/bin/open x-apple.systempreferences:com.apple.Touch-ID-Settings.extension"}},
		{"another spelling is no permission", mac(0), told{}, []string{"permissions", "ask", "local-network"}, 2, "", "permissions.no-permission: local-network", nil},
		{"a permission that is none", mac(0), told{}, []string{"permissions", "ask", "Microphone"}, 2, "", "permissions.no-permission: Microphone", nil},
		{"a plugin's permission is never the program's", mac(0), told{}, []string{"permissions", "ask", "accessibility"}, 2, "", "permissions.no-permission: accessibility", nil},
		{"a permission told granted", mac(0), granted, []string{"permissions", "ask", "Notifications"}, 2, "", "permissions.already-granted: Notifications", nil},
		{"settings that do not open", mac(1), told{}, []string{"permissions", "ask", "Local Network"}, 1, "", "permissions.not-opened: Privacy & Security, Local Network: LSOpenURLsWithRole() failed", []string{"/usr/bin/open " + pane}},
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

// value: a name as a manifest writes a word, so `Screen Recording` and `screen-recording` are one word.
func worded(name string) string {
	return strings.ReplaceAll(strings.ToLower(name), " ", "-")
}

// invariant: the two lists never share a word: no permission the program asks of its Mac is a word a plugin's
// manifest may need in its machine, whatever its case and its spaces, read from the schema the manifest is held to.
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
			if mine := worded(name); mine == word || strings.Contains(mine, word) || strings.Contains(word, mine) {
				t.Errorf("the program asks %q of its Mac, and a plugin may need %q", name, word)
			}
		}
	}
}

// invariant: a door that cannot run `open` is a failure to open, never a permission asked.
func TestADoorThatCannotRunOpenIsNotOpened(t *testing.T) {
	empty := &fake.Runner{Programs: map[string]fake.Program{}}
	exit, _, refused := run(t, permissions.Over(empty, told{}), "permissions", "ask", "Open at login")
	if exit != 1 || !strings.HasPrefix(refused, "permissions.not-opened: General, Login Items: ") {
		t.Errorf("exit %d, %q", exit, refused)
	}
}
