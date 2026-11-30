package specs_test

import (
	"context"
	"encoding/json"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/application"
	"spwn.sh/extensions/storage/specs/fake"
	"spwn.sh/specs/systems"
)

const (
	npm   = ".npm/_cacache"
	xcode = "Library/Developer/Xcode/DerivedData"
)

// value: a system whose home keeps an npm cache of 3 MB and Xcode's derived data, which its user cannot read.
func cached(system systems.System) systems.System {
	home := system.Ground.Home
	system.Ground.Files = map[string]string{
		home + "/" + npm + "/index-v5/aa":   strings.Repeat("n", 3*1024*1024-8*1024),
		home + "/" + xcode + "/App/Build/x": "x",
	}
	system.Ground.Modes = map[string]fs.FileMode{home + "/" + xcode: fs.ModeDir}
	return system
}

// value: the Usage a cached system answers through Storage, with the host keeping one image of 2 MB.
func shown(t *testing.T, machine extension.Machine, bound time.Duration) (contract.Usage, error) {
	t.Helper()
	images := fake.Images{Folders: map[string][]int{".spwn/images": {2 * 1024 * 1024}}}
	return application.Disk{Images: images, Bound: bound}.Usage(context.Background(), machine, contract.NoInput{})
}

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, storage.Extension())
}

// invariant: on each system, the disk is the one `df` reads, the home is asked once, and each cache is sized by its
// whole path from that home: one there is a row, one the user cannot read is named as unread and never sized, and one
// that is not there is no row.
func TestTheCachesOfTheHomeAreSizedByTheirWholePathOnEachSystem(t *testing.T) {
	for _, system := range systems.All() {
		dev := extensiontest.NewMachine("dev", storage.Extension()).On(cached(system))
		usage, err := shown(t, dev, time.Minute)
		want := contract.Usage{Machine: "dev", Used: 4748, Free: 24839, Images: 2,
			Rebuilt: []contract.Rebuildable{{Plugin: "npm", Goes: "npm cache", Size: 3}},
			Unread:  []contract.Unread{{Folder: xcode, Why: contract.CouldNotRead}}}
		if err != nil || !same(usage, want) {
			t.Errorf("%s: got %+v, %v\nwant %+v", system.Name, usage, err, want)
		}
		home := system.Ground.Home
		ran := []string{"df -Pk /", "printenv HOME", "du -skPx " + home + "/" + xcode, "du -skPx " + home + "/" + npm}
		if !slices.Equal(dev.Ran, ran) {
			t.Errorf("%s: ran %q, want %q", system.Name, dev.Ran, ran)
		}
	}
}

// invariant: a command of the machine may start in another folder than the home: the caches are still sized from the
// home the machine named.
func TestACommandThatStartsElsewhereThanTheHomeSizesTheSameCaches(t *testing.T) {
	for _, system := range systems.All() {
		elsewhere := cached(system)
		elsewhere.Ground.Workdir = "/"
		usage, err := shown(t, extensiontest.NewMachine("dev", storage.Extension()).On(elsewhere), time.Minute)
		if err != nil || len(usage.Rebuilt) != 1 || usage.Rebuilt[0].Size != 3 || len(usage.Unread) != 1 {
			t.Errorf("%s, started at the root: got %+v, %v", system.Name, usage, err)
		}
	}
}

// invariant: a machine that names no home has caches nobody can say are absent: the read fails in its own words,
// and no cache is sized.
func TestAHomeThatCannotBeReadFailsTheReadAndSizesNoCache(t *testing.T) {
	mute := cached(systems.Ubuntu())
	mute.Capabilities = slices.DeleteFunc(slices.Clone(mute.Capabilities), func(program string) bool { return program == "printenv" })
	dev := extensiontest.NewMachine("dev", storage.Extension()).On(mute)
	_, err := shown(t, dev, time.Minute)
	if want := "storage.unreadable: dev: the home: ubuntu-24.04 has no printenv: a step runs a program the system has"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
	if slices.ContainsFunc(dev.Ran, func(line string) bool { return strings.HasPrefix(line, "du ") }) {
		t.Errorf("a cache was sized with no home: %q", dev.Ran)
	}
}

// value: a machine whose `du` never ends until it is told to stop.
type stalled struct {
	*extensiontest.Machine
}

func (s stalled) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	if command[0] == "du" {
		<-ctx.Done()
		return extension.Ran{}, ctx.Err()
	}
	return s.Machine.Run(ctx, command...)
}

// invariant: each cache is sized within the bound: one `du` has not finished by then is named as too slow, never
// sized and never absent, and the read answers.
func TestACacheSizedPastTheBoundIsNamedTooSlow(t *testing.T) {
	dev := extensiontest.NewMachine("dev", storage.Extension()).On(cached(systems.MacOS()))
	usage, err := shown(t, stalled{dev}, 20*time.Millisecond)
	want := []contract.Unread{{Folder: xcode, Why: contract.TooSlow}, {Folder: npm, Why: contract.TooSlow}}
	if err != nil || len(usage.Rebuilt) != 0 || !slices.Equal(usage.Unread, want) {
		t.Errorf("got %+v, %v", usage, err)
	}
}

// invariant: through the command the core derives, `storage show` answers the same read, with the real adapter over a
// project folder that keeps one image.
func TestStorageShowAnswersTheReadThroughItsCommand(t *testing.T) {
	project := t.TempDir()
	t.Chdir(project)
	if err := os.MkdirAll(filepath.Join(project, ".spwn", "images"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(project, ".spwn", "images", "base.img"), make([]byte, 2*1024*1024), 0o644); err != nil {
		t.Fatal(err)
	}
	dev := extensiontest.NewMachine("dev", storage.Extension()).On(cached(systems.Ubuntu()))
	exit, answered, refused := dev.Command("storage", "show", "--on", "dev")
	want := `{"machine":"dev","used":4748,"free":24839,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3}],"unread":[{"folder":"Library/Developer/Xcode/DerivedData","why":"unreadable"}]}` + "\n"
	if exit != 0 || answered != want || refused != "" {
		t.Errorf("exit %d\n answered %q\n     want %q\n refused %q", exit, answered, want, refused)
	}
}

func same(got, want contract.Usage) bool {
	a, _ := json.Marshal(got)
	b, _ := json.Marshal(want)
	return string(a) == string(b)
}

// invariant: the page draws what was read and nothing else: a folder that is not there is no row, one that could not
// be read or was too slow to size is named and never sized, and the npm cache is said by its word.
func TestThePageSaysWhatWasReadAndNamesWhatWasNot(t *testing.T) {
	e := storage.Extension()
	answer := json.RawMessage(`{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3072}],"unread":[{"folder":"Library/Developer/Xcode/DerivedData","why":"unreadable"},{"folder":".npm/_cacache","why":"too-slow"}]}`)
	document, err := e.Pages[0].Blocks(answer)
	if err != nil {
		t.Fatal(err)
	}
	drawn, err := json.Marshal(document)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"actions":[{"kind":"call","asks":{"kind":"yes"},"call":"storage.free","label":"Free 3 GB","target":"dev","weight":"primary"},{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"storage.move","label":"Move a folder","weight":"plain"}],` +
		`"blocks":[{"kind":"shares","parts":[{"amount":{"unit":"GB","value":3},"label":"Caches"},{"amount":{"unit":"GB","value":2},"label":"Not sorted yet"}],"rest":{"amount":{"unit":"GB","value":5},"label":"Free"}},` +
		`{"kind":"table","aside":{"kind":"text","quiet":true,"text":"by plugin · nothing of yours is lost · not read: Library/Developer/Xcode/DerivedData · too slow to size: .npm/_cacache"},"columns":["Plugin","What goes","Size",""],"none":"Nothing can be rebuilt.",` +
		`"rows":[[{"kind":"named","label":"npm","mark":"plugin","nested":false},{"kind":"text","quiet":true,"text":"npm cache"},{"kind":"amount","amount":{"unit":"GB","value":3}},{"kind":"action","action":{"kind":"call","asks":{"kind":"yes"},"call":"storage.free","label":"Free","waits":"Waits for storage free to free one plugin alone.","weight":"plain"}}]],"title":"Can be rebuilt"},` +
		`{"kind":"table","aside":{"kind":"text","quiet":true,"text":"what a plugin keeps in the home · nothing rebuilds it"},"columns":["Plugin","What goes",""],"none":"Nothing to erase.",` +
		`"rows":[[{"kind":"named","label":"npm","mark":"plugin","nested":false},{"kind":"text","quiet":true,"text":".npm"},` +
		`{"kind":"action","action":{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"storage.erase","label":"Erase data","target":"npm","weight":"danger"}}]],"title":"Erased for good"}],` +
		`"says":"dev · 5 GB used of 10 GB"}`
	if string(drawn) != want {
		t.Errorf("the page:\n got %s\nwant %s", drawn, want)
	}
}

// invariant: an erase takes what nothing rebuilds, so it is offered under words that say so, never in a table whose
// title promises a rebuild or whose aside says nothing of the owner's is lost.
func TestAnEraseIsNeverOfferedAsSomethingRebuilt(t *testing.T) {
	answer := json.RawMessage(`{"machine":"dev","used":5120,"free":5120,"images":2,"rebuilt":[{"plugin":"npm","goes":"npm cache","size":3072}],"unread":[]}`)
	document, err := storage.Extension().Pages[0].Blocks(answer)
	if err != nil {
		t.Fatal(err)
	}
	erases := 0
	for _, block := range document.Blocks {
		table, ok := block.(extension.Table)
		if !ok {
			continue
		}
		aside, _ := table.Aside.(extension.Text)
		for _, row := range table.Rows {
			for _, cell := range row {
				pressed, ok := cell.(extension.Pressed)
				if !ok {
					continue
				}
				if ask, ok := pressed.Action.(extension.Ask); ok && ask.Call == contract.Erase.Name {
					erases++
					if strings.Contains(strings.ToLower(table.Title), "rebuilt") || strings.Contains(aside.Text, "nothing of yours is lost") {
						t.Errorf("the erase of %s is offered in the table %q, said %q", ask.Target, table.Title, aside.Text)
					}
				}
			}
		}
	}
	if erases != 1 {
		t.Errorf("the page offers %d erases of npm, want 1", erases)
	}
}

// invariant: the key plans one step when the machine has less free than its file declares, and none when it has
// enough; the check finds a disk under a tenth free, and says the command that repairs it.
func TestTheKeyAndTheCheckReadTheSameDisk(t *testing.T) {
	e := storage.Extension()
	ctx := context.Background()
	full := systems.Ubuntu()
	full.Ground.Hardware.Root.Size, full.Ground.Hardware.Root.Used = 10*1024*1024*1024, 9500*1024*1024
	tight := extensiontest.NewMachine("dev", e).On(full)
	steps, err := e.Keys[0].Plan(ctx, tight, json.RawMessage(`{"free":2000}`))
	if err != nil || len(steps) != 1 || steps[0].Does() != "free the caches of dev: 740 MB free, 2000 wanted" {
		t.Errorf("less free than wanted: got %+v, %v", steps, err)
	}
	if steps, err := e.Keys[0].Plan(ctx, tight, json.RawMessage(`{"free":500}`)); err != nil || len(steps) != 0 {
		t.Errorf("enough free: got %+v, %v", steps, err)
	}
	findings, err := e.Checks[0].Read(ctx, tight)
	want := extension.Finding{Says: "dev is nearly full: 740 MB free of 10240", Repair: "run `storage free dev`"}
	if err != nil || len(findings) != 1 || findings[0] != want {
		t.Errorf("a disk under a tenth free: got %+v, %v", findings, err)
	}
	if findings, err := e.Checks[0].Read(ctx, tight.Configure("nearly-full", "5")); err != nil || len(findings) != 0 {
		t.Errorf("the same disk, configured to warn under a twentieth: got %+v, %v", findings, err)
	}
}
