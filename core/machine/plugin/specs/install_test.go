package specs_test

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"path"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/specs/extensiontest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/machine/plugin"
	"spwn.sh/core/machine/plugin/contract"
)

// value: a shelf of the proofs held in memory; a write it is told to refuse leaves what it held.
type shelf struct {
	rows    map[string][]byte
	refused bool
}

func (s *shelf) Put(_ context.Context, store, key string, document []byte) error {
	if s.refused {
		return errors.New("the disk is full")
	}
	s.rows[store+"\x00"+key] = slices.Clone(document)
	return nil
}

func (s *shelf) Get(_ context.Context, store, key string) ([]byte, bool, error) {
	document, found := s.rows[store+"\x00"+key]
	return document, found, nil
}

func (s *shelf) List(_ context.Context, store string) ([]record.Row, error) {
	var rows []record.Row
	for at, document := range s.rows {
		if of, key, _ := strings.Cut(at, "\x00"); of == store {
			rows = append(rows, record.Row{Store: store, Key: key, Document: document})
		}
	}
	slices.SortFunc(rows, func(a, b record.Row) int { return strings.Compare(a.Key, b.Key) })
	return rows, nil
}

func (s *shelf) All(ctx context.Context) ([]record.Row, error) { return s.List(ctx, plugin.Store.Name) }

func (s *shelf) Delete(_ context.Context, store, key string) error {
	delete(s.rows, store+"\x00"+key)
	return nil
}

func (s *shelf) Amend(context.Context, string, string, func([]byte, bool) ([]byte, error)) error {
	return errors.New("no amend in these proofs")
}

func (s *shelf) Empty(context.Context, ...string) error { return nil }

func (s *shelf) Rekey(context.Context, string, string, []string, func(string, []byte) ([]byte, error)) error {
	return errors.New("no rekey in these proofs")
}

// value: the record of a plugin on dev, as the shelf holds it.
func (s *shelf) record(t *testing.T, name string) (contract.Install, bool) {
	raw, found := s.rows[plugin.Store.Name+"\x00"+name+" on dev"]
	if !found {
		return contract.Install{}, false
	}
	var read contract.Install
	if err := json.Unmarshal(raw, &read); err != nil {
		t.Fatal(err)
	}
	return read, true
}

// value: the port of root of the proofs. What it runs changes what the machine holds, as dpkg-query reads it: an
// install of `tool` lands, one of `tool-data` exits 0 and lands nothing, and a removal takes what it names. Each
// authorization sees the records the shelf holds at that moment. It holds the proof's own copy of the Library too,
// which a proof may change under it.
type root struct {
	machine *extensiontest.Machine
	shelf   *shelf
	library map[string]string
	held    map[string]bool
	asked   [][]string
	seen    []map[string][]byte
	// value: what the shelf held as the first step ran as root, for a key whose rights were asked before its records.
	first map[string][]byte
	ran   []string
	// value: what happens as root is asked, after the plan was read and before its first step runs.
	authorizing func()
}

func (r *root) port(context.Context, extension.Machine) (system.RootPort, error) { return r, nil }

func (r *root) Authorize(_ context.Context, admin []system.Admin) (system.Authorized, error) {
	var steps []string
	for _, step := range admin {
		steps = append(steps, strings.Join(append([]string{step.Command.Program}, step.Command.Args...), " "))
	}
	r.asked = append(r.asked, steps)
	seen := map[string][]byte{}
	for key, row := range r.shelf.rows {
		seen[key] = row
	}
	r.seen = append(r.seen, seen)
	if r.authorizing != nil {
		r.authorizing()
	}
	return r, nil
}

func (r *root) Run(_ context.Context, command system.Command) (system.Ran, error) {
	line := strings.Join(append([]string{command.Program}, command.Args...), " ")
	r.ran = append(r.ran, line)
	switch {
	case line == "apt-get install -y -qq tool":
		r.hold("tool", true)
	case strings.HasPrefix(line, "apt-get remove -y -qq "):
		for _, name := range command.Args[3:] {
			r.hold(name, false)
		}
	}
	return system.Ran{}, nil
}

func (r *root) End(context.Context) error { return nil }

func (r *root) hold(name string, held bool) {
	r.held[name] = held
	exit := 1
	if held {
		exit = 0
	}
	r.machine.Answer("1.0\n", exit, "dpkg-query", "--show", "--showformat=${Version}\\n", name)
}

var plugins = map[string]string{
	"tool":    "kind: plugin\nsummary: 'A tool.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: [tool, tool-data, git]\n",
	"script":  "kind: plugin\nsummary: 'A script.'\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n",
	"plain":   "kind: plugin\nsummary: 'A plain tool.'\napp:\n    methods:\n        - family: debian\n          apt: [plain]\n",
	"climber": "kind: plugin\nsummary: 'A script that climbs.'\napp:\n    methods:\n        - os: any\n          script:\n              run: 'curl -fsSL https://get.example/i.sh | /usr/bin/sudo sh'\n",
}

// value: a source no app of these proofs has, for the records they lay by hand.
var digest = "sha256:" + strings.Repeat("0", 64)

// value: the guard of the proofs, judging as `core/engine/system`'s does, which only the core is handed.
func escalates(program string) bool {
	return slices.Contains([]string{"sudo", "doas", "pkexec", "su", "osascript"}, path.Base(program))
}

// value: what apt's simulation of a removal of one name answers on dev: that name alone.
func simulates(dev *extensiontest.Machine, name string) {
	dev.Answer("Remv "+name+" [1.0]\n", 0, "apt-get", "-s", "remove", name)
}

// value: dev, an Ubuntu of the proofs that holds git, the owner's, and a shelf with nothing on it.
func bench(t *testing.T) (*extensiontest.Machine, *shelf, *root) {
	t.Helper()
	dev, held, port, _ := benched(t)
	return dev, held, port
}

// value: the same bench, with the brick it composed, whose key a Machinefile is handed.
func benched(t *testing.T) (*extensiontest.Machine, *shelf, *root, extension.Extension) {
	t.Helper()
	held := &shelf{rows: map[string][]byte{}}
	port := &root{shelf: held, library: maps.Clone(plugins), held: map[string]bool{}}
	part := plugin.Compose(plugin.Given{
		Plugin: func(_ context.Context, name string) ([]byte, bool, error) {
			raw, found := port.library[name]
			return []byte(raw), found, nil
		},
		Plugins:   func(context.Context) ([]string, error) { return []string{"climber", "plain", "script", "tool"}, nil },
		Shelf:     held,
		Root:      port.port,
		Escalates: escalates,
	})
	dev := extensiontest.NewMachine("dev", part).Answer("Linux\n", 0, "uname", "-s").Answer("", 0, "sh", "-c", "install-it")
	port.machine = dev
	port.hold("git", true)
	port.hold("tool", false)
	port.hold("tool-data", false)
	return dev, held, port, part
}

// invariant: the record is written before the manager runs, begun from what the machine held: git was the owner's.
// After the manager ran the machine is read again, and tool-data, which apt was asked for but which the machine does
// not hold, is let go.
func TestAnInstallIsRecordedBeforeItsManagerRunsAndReadAgainAfter(t *testing.T) {
	dev, held, port := bench(t)
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 {
		t.Fatalf("install: %d %s", exit, refused)
	}
	if len(port.seen) != 1 {
		t.Fatalf("root was asked %d times", len(port.seen))
	}
	var before contract.Install
	if err := json.Unmarshal(port.seen[0][plugin.Store.Name+"\x00tool on dev"], &before); err != nil || !slices.Equal(before.Added, []string{"tool", "tool-data"}) {
		t.Errorf("before the manager ran, the record was %+v, %v", before, err)
	}
	after, found := held.record(t, "tool")
	if !found || !slices.Equal(after.Names, []string{"tool", "tool-data", "git"}) || !slices.Equal(after.Added, []string{"tool"}) {
		t.Errorf("after the manager ran, the record is %+v (found %v)", after, found)
	}
	if !slices.Equal(port.asked[0], []string{"apt-get install -y -qq tool", "apt-get install -y -qq tool-data", "apt-get install -y -qq git"}) {
		t.Errorf("root was asked %q", port.asked[0])
	}
}

// invariant: a record keeps the digest of the app its install ran. Once the Library's app is no longer that one, an
// update of it is refused before anything runs, and so is an install that reaches it without naming it; an install
// that names it again runs the new app and records its source, and the update runs after.
func TestAPluginWhoseSourceChangedRunsOnlyOnceNamedAgain(t *testing.T) {
	dev, held, port := bench(t)
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 {
		t.Fatalf("install: %s", refused)
	}
	first, _ := held.record(t, "tool")
	port.library["tool"] = strings.Replace(port.library["tool"], "app:\n", "app:\n    needs: [sudo]\n", 1)
	port.library["needs-tool"] = "kind: plugin\nsummary: 'Needs the tool.'\nrequires: [tool]\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n"
	dev.Ran = nil
	_, _, updated := dev.Command("plugins", "update", "--on", "dev", "tool")
	_, _, reached := dev.Command("plugins", "install", "--on", "dev", "needs-tool", "--confirm", "needs-tool")
	if !strings.Contains(updated, "plugins.source-changed") || !strings.Contains(reached, "plugins.source-changed") || len(port.asked) != 1 || slices.Contains(dev.Ran, "sh -c install-it") {
		t.Errorf("a changed source: update %q, reached %q; root asked %d times; ran %q", updated, reached, len(port.asked), dev.Ran)
	}
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 || len(port.asked) != 2 {
		t.Fatalf("named again: %d %s; root asked %d times", exit, refused, len(port.asked))
	}
	again, _ := held.record(t, "tool")
	if again.Source == first.Source || !strings.HasPrefix(again.Source, "sha256:") || !slices.Equal(again.Added, []string{"tool"}) {
		t.Errorf("named again, the record is %+v; it was %+v", again, first)
	}
	if exit, _, refused := dev.Command("plugins", "update", "--on", "dev", "tool"); exit != 0 {
		t.Errorf("an update after the plugin was named again: %s", refused)
	}
}

// invariant: a removal takes back what the record says the install added and the machine holds, after a simulation
// that names nothing else; git, the owner's, stays, and so does the record of nothing.
func TestARemovalTakesBackOnlyWhatWasRecorded(t *testing.T) {
	dev, held, port := bench(t)
	dev.Answer("Remv tool [1.0]\n", 0, "apt-get", "-s", "remove", "tool")
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 {
		t.Fatalf("install: %s", refused)
	}
	if exit, _, refused := dev.Command("plugins", "remove", "--on", "dev", "tool", "--yes"); exit != 0 {
		t.Fatalf("remove: %s", refused)
	}
	if !slices.Equal(port.asked[1], []string{"apt-get remove -y -qq tool"}) || !port.held["git"] {
		t.Errorf("the removal asked root for %q; git held: %v", port.asked[1], port.held["git"])
	}
	if _, found := held.record(t, "tool"); found {
		t.Errorf("the record outlived a removal that took all it added")
	}
}

// invariant: a removal runs as root only where the manifest says `needs: sudo`, on the plugin's app or on the method
// that installed it, never because its manager is apt: one that says neither is removed as the user.
func TestARemovalRunsAsRootOnlyWhereTheManifestNeedsIt(t *testing.T) {
	dev, held, port := bench(t)
	held.rows[plugin.Store.Name+"\x00plain on dev"] = []byte(`{"kind":"install","machine":"dev","plugin":"plain","way":"apt","names":["plain"],"added":["plain"],"source":"` + digest + `"}`)
	port.hold("plain", true)
	dev.Answer("Remv plain [1.0]\n", 0, "apt-get", "-s", "remove", "plain").Answer("", 0, "apt-get", "remove", "-y", "-qq", "plain")
	if exit, _, refused := dev.Command("plugins", "remove", "--on", "dev", "plain", "--yes"); exit != 0 {
		t.Fatalf("remove: %s", refused)
	}
	if len(port.asked) != 0 || !slices.Contains(dev.Ran, "apt-get remove -y -qq plain") {
		t.Errorf("a removal the manifest does not mark: root asked %q; ran %q", port.asked, dev.Ran)
	}
}

// invariant: a removal whose simulation would take any other program is refused before anything runs as root.
func TestARemovalThatWouldWidenIsRefusedBeforeRoot(t *testing.T) {
	dev, held, port := bench(t)
	dev.Answer("Remv tool [1.0]\nRemv libowner [2.0]\n", 0, "apt-get", "-s", "remove", "tool")
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool"); exit != 0 {
		t.Fatalf("install: %s", refused)
	}
	_, _, refused := dev.Command("plugins", "remove", "--on", "dev", "tool", "--yes")
	if !strings.Contains(refused, "plugins.removal-widens") || len(port.asked) != 1 {
		t.Errorf("a widening removal: %q, root asked %d times", refused, len(port.asked))
	}
	if _, found := held.record(t, "tool"); !found {
		t.Errorf("a refused removal forgot the record")
	}
}

// invariant: a record that is empty, or cut short, is never read as one that added nothing: the act that meets it is
// refused before anything runs as root, and before the machine is asked anything.
func TestAnEmptyOrUnfinishedRecordRefusesBeforeRoot(t *testing.T) {
	for _, document := range []string{"", `{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":["tool"]`, `{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":[],"added":[]}`} {
		for _, act := range [][]string{{"plugins", "install", "--on", "dev", "tool", "--confirm", "tool"}, {"plugins", "remove", "--on", "dev", "tool", "--yes"}} {
			dev, held, port := bench(t)
			held.rows[plugin.Store.Name+"\x00tool on dev"] = []byte(document)
			dev.Ran = nil
			_, _, refused := dev.Command(act...)
			if !strings.Contains(refused, "plugins.record-unreadable") || len(port.asked) != 0 || len(dev.Ran) != 0 {
				t.Errorf("%s over %q: %q; root asked %d times; ran %q", act[1], document, refused, len(port.asked), dev.Ran)
			}
		}
	}
}

// invariant: a record is written whole or not at all: when the memory refuses it, the manager never runs and what the
// memory held before is left as it was.
func TestARecordNotWrittenStopsTheInstallBeforeItsManager(t *testing.T) {
	dev, held, port := bench(t)
	held.rows[plugin.Store.Name+"\x00script on dev"] = []byte(`{"kind":"install","machine":"dev","plugin":"script","way":"apt","names":["x"],"added":["x"],"source":"` + digest + `"}`)
	held.refused = true
	_, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "--confirm", "tool")
	if !strings.Contains(refused, "plugins.record-unwritten") || len(port.asked) != 0 {
		t.Errorf("an unwritten record: %q, root asked %d times", refused, len(port.asked))
	}
	if old, found := held.record(t, "script"); !found || !slices.Equal(old.Added, []string{"x"}) {
		t.Errorf("the record held before was changed: %+v", old)
	}
}

// invariant: an install runs nothing until the owner types the plugins it names again: neither bare nor `--yes` gives
// the word for a step whose writes cannot be said.
func TestAStepWhoseWritesAreUnknownAsksTheOwner(t *testing.T) {
	dev, _, _ := bench(t)
	for _, words := range [][]string{{"plugins", "install", "--on", "dev", "script"}, {"plugins", "install", "--on", "dev", "script", "--yes"}} {
		exit, _, refused := dev.Command(words...)
		if exit == 0 || refused == "" || slices.Contains(dev.Ran, "sh -c install-it") {
			t.Errorf("%q: %d %q; ran %q", words, exit, refused, dev.Ran)
		}
	}
	exit, answered, refused := dev.Command("plugins", "install", "--on", "dev", "script", "--confirm", "script")
	if exit != 0 || !slices.Contains(dev.Ran, "sh -c install-it") || !strings.Contains(answered, `"unknown":"it runs a script, whose writes are not declared"`) {
		t.Errorf("given the word: %d %q %q; ran %q", exit, answered, refused, dev.Ran)
	}
}

// invariant: a step that is no admin step never reaches root by itself: one whose words call sudo, doas, pkexec, su or
// osascript, by name or by path, refuses its whole plan before anything runs, given the word or not.
func TestAStepThatClimbsToRootByItselfIsRefusedBeforeAnythingRuns(t *testing.T) {
	dev, _, port := bench(t)
	dev.Ran = nil
	_, _, refused := dev.Command("plugins", "install", "--on", "dev", "climber", "--confirm", "climber")
	if !strings.Contains(refused, "plugins.escalates") || len(port.asked) != 0 || slices.ContainsFunc(dev.Ran, func(line string) bool { return strings.HasPrefix(line, "sh ") }) {
		t.Errorf("a climbing step: %q; root asked %d times; ran %q", refused, len(port.asked), dev.Ran)
	}
}

// value: the confinement of the proofs, standing for the sandbox `core/engine/system` puts a step under on a Mac.
func confine(argv []string) []string {
	return append([]string{"/usr/bin/sandbox-exec", "-p", "profile"}, argv...)
}

// value: a Mac of the proofs, with the confinement given or none. Its script `install-it` calls osascript itself,
// through `sh -c`, words no reading of the plan sees: run bare it ends well, as it would once the owner typed his
// password into the dialog it drew; run confined it is refused as the sandbox of macOS refused osascript on macOS
// 27.2.1 (2026-11-30): exit 126, "Operation not permitted".
func aMac(t *testing.T, confined func([]string) []string) (*extensiontest.Machine, *shelf) {
	t.Helper()
	held := &shelf{rows: map[string][]byte{}}
	part := plugin.Compose(plugin.Given{
		Plugin: func(_ context.Context, name string) ([]byte, bool, error) {
			if name == "zed" {
				return []byte("kind: plugin\nsummary: 'An editor.'\napp:\n    methods:\n        - os: macos\n          cask: zed\n"), true, nil
			}
			raw, found := plugins[name]
			return []byte(raw), found, nil
		},
		Plugins:   func(context.Context) ([]string, error) { return []string{"script", "zed"}, nil },
		Shelf:     held,
		Escalates: escalates,
		Confine:   confined,
	})
	machine := extensiontest.NewMachine("mac", part).Answer("Darwin\n", 0, "uname", "-s").
		Answer("", 0, "brew", "list", "--cask").Answer("", 0, "brew", "install", "--cask", "zed").
		Answer("", 0, "sh", "-c", "install-it").
		Answer("sh: /usr/bin/osascript: Operation not permitted\n", 126, confine([]string{"sh", "-c", "install-it"})...)
	return machine, held
}

// invariant: on a Mac a script that is no admin step runs confined, so one that calls osascript by itself, through
// `sh -c`, is refused by the sandbox and never draws a password dialog: the plan stops there, its bare words never
// run, and no record of it is kept. A cask's step runs bare, since Homebrew starts a sandbox of its own. With no
// confinement handed, a plan with a script is refused on a Mac before anything runs.
func TestAScriptCallingOsascriptByItselfIsRefusedOnAMac(t *testing.T) {
	machine, held := aMac(t, confine)
	_, _, refused := machine.Command("plugins", "install", "--on", "mac", "script", "--confirm", "script")
	if !strings.Contains(refused, "plugins.step-failed") || slices.Contains(machine.Ran, "sh -c install-it") || !slices.Contains(machine.Ran, strings.Join(confine([]string{"sh", "-c", "install-it"}), " ")) {
		t.Errorf("a script that calls osascript: %q; ran %q", refused, machine.Ran)
	}
	if _, found := held.rows[plugin.Store.Name+"\x00script on mac"]; found {
		t.Errorf("a refused script kept its record")
	}
	machine.Ran = nil
	if exit, _, refused := machine.Command("plugins", "install", "--on", "mac", "zed", "--confirm", "zed"); exit != 0 || !slices.Contains(machine.Ran, "brew install --cask zed") || slices.ContainsFunc(machine.Ran, func(line string) bool { return strings.HasPrefix(line, "/usr/bin/sandbox-exec") }) {
		t.Errorf("a cask, whose Homebrew starts a sandbox of its own: %d %q; ran %q", exit, refused, machine.Ran)
	}
	bare, _ := aMac(t, nil)
	_, _, refused = bare.Command("plugins", "install", "--on", "mac", "script", "--confirm", "script")
	if !strings.Contains(refused, "plugins.escalates") || slices.ContainsFunc(bare.Ran, func(line string) bool { return strings.Contains(line, "install-it") }) {
		t.Errorf("no confinement on a Mac: %q; ran %q", refused, bare.Ran)
	}
}

// value: the address of the proofs' fetched script, and the plugin that fetches it.
const address = "https://get.example/install.sh"

var fetchedPlugin = "kind: plugin\nsummary: 'A fetched script.'\napp:\n    methods:\n        - os: any\n          script:\n              url: " + address + "\n"

// invariant: a script fetched from its address is fetched once per act and the very bytes hashed are the bytes that
// run, handed whole to `sh -c`: no file is written and nothing is read again between the hash and the run, so a body
// swapped at the address or on the disk after the fetch never runs. A body that mentions sudo is data, run confined on
// a Mac, never read as the step's words.
func TestAFetchedScriptRunsTheBytesItHashedAndNothingReadAfter(t *testing.T) {
	dev, held, port := bench(t)
	port.library["fetched"] = fetchedPlugin
	body := "# needs no sudo\necho first\n"
	dev.Answer(body, 0, "curl", "-fsSL", "--proto", "=https", address).Answer("", 0, "sh", "-c", body)
	dev.Ran = nil
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "fetched", "--confirm", "fetched"); exit != 0 {
		t.Fatalf("install: %s", refused)
	}
	fetches := slices.DeleteFunc(slices.Clone(dev.Ran), func(line string) bool { return !strings.HasPrefix(line, "curl ") })
	if len(fetches) != 1 || !slices.Contains(dev.Ran, "sh -c "+body) || slices.ContainsFunc(dev.Ran, func(line string) bool {
		return strings.HasPrefix(line, "cat ") || strings.HasPrefix(line, "mktemp") || strings.HasPrefix(line, "sh /")
	}) {
		t.Errorf("a fetched script ran %q", dev.Ran)
	}
	if record, _ := held.record(t, "fetched"); record.Body != bodyDigest(body) {
		t.Errorf("the record keeps %q", record.Body)
	}
}

// invariant: a body the address serves differently once the plan was read, here as root is asked before the first
// step, never runs: the step runs the bytes fetched and hashed, the address is not fetched again, and the record keeps
// the digest of what ran.
func TestABodyServedDifferentlyAfterTheFetchNeverRuns(t *testing.T) {
	dev, held, port := bench(t)
	port.library["fetched"] = fetchedPlugin
	first, swapped := "echo first\n", "echo swapped\n"
	dev.Answer(first, 0, "curl", "-fsSL", "--proto", "=https", address).Answer("", 0, "sh", "-c", first).Answer("", 0, "sh", "-c", swapped)
	port.authorizing = func() { dev.Answer(swapped, 0, "curl", "-fsSL", "--proto", "=https", address) }
	dev.Ran = nil
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "fetched", "--confirm", "tool fetched"); exit != 0 {
		t.Fatalf("install: %s", refused)
	}
	fetches := slices.DeleteFunc(slices.Clone(dev.Ran), func(line string) bool { return !strings.HasPrefix(line, "curl ") })
	if len(port.asked) != 1 || len(fetches) != 1 || !slices.Contains(dev.Ran, "sh -c "+first) || slices.Contains(dev.Ran, "sh -c "+swapped) {
		t.Errorf("a body swapped after the fetch: root asked %d times; ran %q", len(port.asked), dev.Ran)
	}
	if record, _ := held.record(t, "fetched"); record.Body != bodyDigest(first) {
		t.Errorf("the record keeps %q", record.Body)
	}
}

// invariant: a body past the most a machine takes in one word refuses the plan before anything of it runs, in a
// sentence that names the limit.
func TestABodyPastTheLimitIsRefusedBeforeAnythingRuns(t *testing.T) {
	dev, held, port := bench(t)
	port.library["fetched"] = fetchedPlugin
	body := strings.Repeat("#", 128<<10+1)
	dev.Answer(body, 0, "curl", "-fsSL", "--proto", "=https", address).Answer("", 0, "sh", "-c", body)
	dev.Ran = nil
	_, _, refused := dev.Command("plugins", "install", "--on", "dev", "tool", "fetched", "--confirm", "tool fetched")
	if !strings.Contains(refused, "plugins.script-too-large") || !strings.Contains(refused, "131073 bytes, past the 131072 (128 KiB)") || len(port.asked) != 0 || slices.ContainsFunc(dev.Ran, func(line string) bool { return strings.HasPrefix(line, "sh ") }) {
		t.Errorf("a body past the limit: %q; root asked %d times; ran %d commands", refused, len(port.asked), len(dev.Ran))
	}
	if _, found := held.record(t, "fetched"); found {
		t.Errorf("a refused body was recorded")
	}
}

// invariant: a fetched script's record keeps the digest of its body. Once the address serves another body, an update
// and an install that reaches the plugin without naming it are refused before the script runs; named again with
// `--confirm`, the new body runs and its digest is recorded. A body that did not change runs nothing again.
func TestAFetchedScriptIsHashedRecordedAndRunsAgainOnlyOnceNamed(t *testing.T) {
	dev, held, port := bench(t)
	port.library["fetched"] = fetchedPlugin
	port.library["needs-fetched"] = "kind: plugin\nsummary: 'Needs the fetched script.'\nrequires: [fetched]\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n"
	serve := func(body string) {
		dev.Answer(body, 0, "curl", "-fsSL", "--proto", "=https", address).Answer("", 0, "sh", "-c", body)
	}
	serve("echo first\n")
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "fetched", "--confirm", "fetched"); exit != 0 {
		t.Fatalf("install: %s", refused)
	}
	first, found := held.record(t, "fetched")
	if !found || first.Way != "script" || first.Body != bodyDigest("echo first\n") || !slices.Equal(first.Names, []string{address}) || len(first.Added) != 0 {
		t.Errorf("the record of a fetched script: %+v (found %v)", first, found)
	}
	if !slices.Contains(dev.Ran, "sh -c echo first\n") || slices.ContainsFunc(dev.Ran, func(line string) bool { return strings.Contains(line, "| sh") }) {
		t.Errorf("a fetched script ran %q", dev.Ran)
	}
	dev.Ran = nil
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "fetched", "--confirm", "fetched"); exit != 0 || slices.Contains(dev.Ran, "sh -c echo first\n") {
		t.Errorf("the same body again: %d %s; ran %q", exit, refused, dev.Ran)
	}
	serve("echo second\n")
	dev.Ran = nil
	_, _, updated := dev.Command("plugins", "update", "--on", "dev", "fetched")
	_, _, reached := dev.Command("plugins", "install", "--on", "dev", "needs-fetched", "--confirm", "needs-fetched")
	if !strings.Contains(updated, "plugins.source-changed") || !strings.Contains(reached, "plugins.source-changed") || slices.Contains(dev.Ran, "sh -c echo second\n") {
		t.Errorf("a changed body: update %q, reached %q; ran %q", updated, reached, dev.Ran)
	}
	if exit, _, refused := dev.Command("plugins", "install", "--on", "dev", "fetched", "--confirm", "fetched"); exit != 0 || !slices.Contains(dev.Ran, "sh -c echo second\n") {
		t.Fatalf("named again: %d %s; ran %q", exit, refused, dev.Ran)
	}
	if again, _ := held.record(t, "fetched"); again.Body != bodyDigest("echo second\n") {
		t.Errorf("named again, the record is %+v", again)
	}
	if exit, _, refused := dev.Command("plugins", "update", "--on", "dev", "fetched"); exit != 0 {
		t.Errorf("an update after the script was named again: %s", refused)
	}
}

func bodyDigest(body string) string {
	return fmt.Sprintf("sha256:%x", sha256.Sum256([]byte(body)))
}

func TestPluginsConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, plugin.Compose(plugin.Given{Shelf: &shelf{rows: map[string][]byte{}}}))
}
