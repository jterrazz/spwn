package specs_test

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

// value: the engine composed with a space that hands this Mac's preferences out, and what the file this Mac follows
// declares under `preferences`: nothing when `follows` is empty.
func preferred(t *testing.T, on *ground) (run func(args ...string) (int, string, string), held *engine.Preferences, key func() extension.Key) {
	t.Helper()
	var keys []extension.Key
	held = &engine.Preferences{}
	spaces := engine.Spaces{
		Parts: func(given engine.Given) []extension.Extension {
			keys = given.Keys
			return nil
		},
		Fleet: func(engine.Reach) engine.Fleet {
			return engine.Fleet{
				Names: func(context.Context) ([]string, error) { return []string{extension.ThisMac}, nil },
				Find:  func(context.Context, string) error { return nil },
			}
		},
		Declared: func(engine.Given) engine.Declared {
			return func(_ context.Context, machine string, key string) (string, json.RawMessage, bool, error) {
				if on.follows == "" || machine != extension.ThisMac || key != "preferences" {
					return "", nil, on.follows != "", nil
				}
				return on.follows, json.RawMessage(on.declared), true, nil
			}
		},
		Calls: func(given engine.Given) []call.Handler {
			*held = given.Preferences
			return nil
		},
	}
	core, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, spaces)
	if err != nil {
		t.Fatal(err)
	}
	folder := t.TempDir()
	t.Chdir(folder)
	opened, err := os.Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = opened.Close() })
	closed, err := core.Remember(context.Background(), int(opened.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = closed() })
	run = func(args ...string) (int, string, string) {
		exit, answered, refused := command.Program{Name: "spwn", Calls: core.Calls}.Told(context.Background(), args)
		return int(exit), strings.TrimSpace(answered), refused
	}
	key = func() extension.Key {
		for _, given := range keys {
			if given.Name == "preferences" {
				return given
			}
		}
		t.Fatal("the engine gives no key `preferences` to the file")
		return extension.Key{}
	}
	return run, held, key
}

const nameSays = `"summary":"the name of this Mac, as other devices see it; spwn init gives it"`

// invariant: a preference is read in one order: the line the file this Mac follows writes for it, then the value its
// owner gave, kept in the memory, then its default; each answer says which gave it.
func TestTheFileThenTheMemoryThenTheDefaultGiveAPreference(t *testing.T) {
	on := &ground{}
	run, held, _ := preferred(t, on)
	if _, answered, _ := run("preferences", "show"); answered != `{"file":"","keys":[{"name":"name","value":"","from":"default",`+nameSays+`}],"unread":[]}` {
		t.Errorf("with nothing given: %s", answered)
	}
	if err := held.Keep(context.Background(), "name", "macbook"); err != nil {
		t.Fatal(err)
	}
	if _, answered, _ := run("preferences", "show"); answered != `{"file":"","keys":[{"name":"name","value":"macbook","from":"memory",`+nameSays+`}],"unread":[]}` {
		t.Errorf("kept in the memory: %s", answered)
	}
	on.follows, on.declared = "Machinefile", `{"name":"studio"}`
	if _, answered, _ := run("preferences", "show"); answered != `{"file":"Machinefile","keys":[{"name":"name","value":"studio","from":"machinefile",`+nameSays+`}],"unread":[]}` {
		t.Errorf("the file gives it over the memory: %s", answered)
	}
	if value, from, err := held.Get(context.Background(), "name"); value != "studio" || from != "machinefile" || err != nil {
		t.Errorf("one preference read: %q from %q, %v", value, from, err)
	}
	on.declared = `{}`
	if _, answered, _ := run("preferences", "show"); !strings.Contains(answered, `"value":"macbook","from":"memory"`) {
		t.Errorf("the file says nothing of it: %s", answered)
	}
}

// invariant: a preference the file gives is never kept over it: the keep is refused with the line to write there,
// and the memory is left as it was.
func TestAPreferenceTheFileGivesIsNeverKept(t *testing.T) {
	run, held, _ := preferred(t, &ground{follows: "Machinefile", declared: `{"name":"studio"}`})
	err := held.Keep(context.Background(), "name", "macbook")
	if err == nil || err.Error() != "engine.preference-declared: Machinefile: preferences: name: macbook" {
		t.Errorf("a keep over the file: %v", err)
	}
	if _, dumped, _ := run("memory", "dump"); strings.Contains(dumped, "preferences.kept") {
		t.Errorf("a refused keep wrote %s", dumped)
	}
}

// invariant: a line under `preferences` the program does not read stops nothing: the released program's keys are each
// said with where what they held is written now, any other with no preference of its name.
func TestALineTheProgramDoesNotReadIsSaidAndStopsNothing(t *testing.T) {
	run, _, key := preferred(t, &ground{follows: "Machinefile", declared: `{"name":"studio","vm_user":"you","off_here":["dock"],"colour":"blue"}`})
	exit, answered, refused := run("preferences", "show")
	want := `{"file":"Machinefile","keys":[{"name":"name","value":"studio","from":"machinefile",` + nameSays + `}],"unread":[` +
		`{"key":"colour","instead":"nothing: no preference has this name, and spwn preferences show lists them"},` +
		`{"key":"off_here","instead":"the extensions key of a Machinefile, or spwn extensions off"},` +
		`{"key":"vm_user","instead":"nothing: a machine's user is the one its image makes"}]}`
	if exit != 0 || answered != want {
		t.Errorf("exit %d, answered %s, refused %q", exit, answered, refused)
	}
	if _, err := key().Plan(context.Background(), nil, json.RawMessage(`{"name":"studio","vm_user":"you"}`)); err != nil {
		t.Errorf("a retired line refuses the plan: %v", err)
	}
}

// invariant: a value under `preferences` that is not text refuses the key whole, at the plan and at every read.
func TestAPreferenceThatIsNotTextIsRefused(t *testing.T) {
	run, _, key := preferred(t, &ground{follows: "Machinefile", declared: `{"name":7}`})
	if exit, _, refused := run("preferences", "show"); exit != 2 || refused != "engine.bad-preferences: name" {
		t.Errorf("exit %d, refused %q", exit, refused)
	}
	for wanted, refused := range map[string]string{`{"name":""}`: "engine.bad-preferences: name", `["name"]`: "engine.bad-preferences: preferences"} {
		if _, err := key().Plan(context.Background(), nil, json.RawMessage(wanted)); err == nil || !strings.HasPrefix(err.Error(), refused) {
			t.Errorf("%s: planned %v", wanted, err)
		}
	}
}
