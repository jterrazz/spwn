package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
	guests "spwn.sh/core/machine/hypervisor/contract"
	hypervisorfake "spwn.sh/core/machine/hypervisor/specs/fake"
	"spwn.sh/core/machine/image"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/application"
	"spwn.sh/core/machine/image/internal/domain"
	"spwn.sh/core/machine/image/internal/infrastructure/own"
)

const (
	base     = "ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222"
	tagged   = "ghcr.io/cirruslabs/ubuntu:24.04"
	devFile  = "machines/dev.yaml"
	devGuest = "build-dev"
)

// value: what a build is handed, held in memory: the made-by-Spwn records of the machines, as the machine brick
// keeps them, and every image phase carried out, each said as `bake <guest> <file>`, with whether the guest was
// Spwn's by its record when its phase ran; and every login its base gave a guest locked, said as `seal <guest>
// <system>`, with whether the guest still ran, and whether it was Spwn's, then.
type built struct {
	made     map[string]string
	baked    []string
	marked   []bool
	fail     error
	sealed   []string
	running  []bool
	unsealed error
	runs     func(guest string) bool
}

func (b *built) builds() own.Builds {
	return own.Builds{
		Held: holding(),
		Mark: func(_ context.Context, guest, from string) error {
			if _, taken := b.made[guest]; taken {
				return errors.New(guest + " is taken")
			}
			b.made[guest] = from
			return nil
		},
		Unmark: func(_ context.Context, guest string) error {
			delete(b.made, guest)
			return nil
		},
		Bake: func(_ context.Context, guest, file string) error {
			_, spwns := b.made[guest]
			b.baked, b.marked = append(b.baked, "bake "+guest+" "+file), append(b.marked, spwns)
			return b.fail
		},
		Seal: func(_ context.Context, guest string, system guests.System) error {
			_, spwns := b.made[guest]
			b.sealed, b.running = append(b.sealed, "seal "+guest+" "+string(system)), append(b.running, spwns && b.runs(guest))
			return b.unsealed
		},
	}
}

// value: the Machinefiles of a project, each resolved to its keys, as the Machinefile's own brick reads them.
type project map[string]map[string]json.RawMessage

func (p project) read(_ context.Context, file string) (map[string]json.RawMessage, error) {
	declared, there := p[file]
	if !there {
		return nil, errors.New(file + " is no file of the project")
	}
	return maps.Clone(declared), nil
}

func from(source string) map[string]json.RawMessage {
	return map[string]json.RawMessage{"vm": json.RawMessage(`{"image":{"from":"` + source + `"}}`), "plugins": json.RawMessage(`["git"]`)}
}

// value: the images of this build over a fake hypervisor whose registry holds the Ubuntu base by its digest, a memory
// that keeps the records of the images, and the build's own records and image phase in memory.
func builder(technology *hypervisorfake.Technology, shelf *record.Process, files project) (application.Images, *built) {
	technology.Registry(base, guests.Linux)
	opened := hypervisorfake.Hypervisor{Technology: technology}
	b := &built{made: map[string]string{}, runs: func(guest string) bool { return technology.Where(guest) != "" }}
	return application.Images{Known: domain.Fetched, Recipes: files.read, Store: own.Images{
		Open:   func(context.Context) (guests.Hypervisor, error) { return opened, nil },
		Book:   record.Open(own.Store, own.Document, shelf),
		Clock:  func() time.Time { return fetched },
		Builds: b.builds(),
	}}, b
}

func failed(t *testing.T, err error, want failure.Code) {
	t.Helper()
	if code(err) != want {
		t.Fatalf("Build = %v; want %s", err, want)
	}
}

// invariant: an image is built from the base its Machinefile's `vm.image.from` pins, fetched by its digest into a
// guest of its own that Spwn made by its record while the image phase runs there, booted behind the Mac; the image is
// made from that guest once it is stopped, and the build guest and its record are gone after.
func TestAnImageIsBuiltFromItsPinnedBaseInAGuestSpwnMade(t *testing.T) {
	technology, ctx := hypervisorfake.New(), context.Background()
	i, b := builder(technology, record.InProcess(), project{devFile: from(base)})
	done, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile})
	if err != nil || !slices.Equal(done.Built, []string{"dev"}) {
		t.Fatalf("Build = %v, %v; want dev built", done, err)
	}
	asked(t, technology, "fetch "+devGuest+" "+base, "boot "+devGuest, "stop "+devGuest, "create dev "+devGuest, "delete "+devGuest)
	if !slices.Equal(b.baked, []string{"bake " + devGuest + " " + devFile}) || !slices.Equal(b.marked, []bool{true}) {
		t.Fatalf("image phases %v, the build guest Spwn's %v; want one, on a guest Spwn made", b.baked, b.marked)
	}
	if !slices.Equal(b.sealed, []string{"seal " + devGuest + " linux"}) || !slices.Equal(b.running, []bool{true}) {
		t.Fatalf("logins locked %v, on a running guest Spwn made %v; want the Linux base's, before its stop", b.sealed, b.running)
	}
	if len(b.made) != 0 {
		t.Fatalf("the records of the build guest stand: %v", b.made)
	}
	shown, err := i.Show(ctx, contract.ImageInput{Image: "dev"})
	if err != nil || shown != (contract.Image{Name: "dev", System: "linux", Source: base, State: contract.Here, Fetched: "2026-11-30T09:00:00Z"}) {
		t.Fatalf("Show = %v, %v; want dev here, built from the base", shown, err)
	}
	listed, err := i.List(ctx, contract.NoInput{})
	if err != nil || len(listed.Images) != 2 || listed.Images[1].Name != "dev" {
		t.Fatalf("List = %v, %v; want macos, then dev", listed, err)
	}
}

// invariant: a build whose image phase fails leaves no image, no build guest and no record of either.
func TestAFailedBuildLeavesNoImageNoBuildGuestAndNoRecord(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i, b := builder(technology, shelf, project{devFile: from(base)})
	b.fail = errors.New("plugins: git: install (exit 100)")
	_, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile})
	failed(t, err, contract.BuildFailed.Code)
	if left, _ := technology.Guests(ctx); len(left) != 0 {
		t.Fatalf("a failed build left %v", left)
	}
	if len(b.made) != 0 {
		t.Fatalf("a failed build left the record of its build guest: %v", b.made)
	}
	if _, found, _ := record.Open(own.Store, own.Document, shelf).Get(ctx, "dev"); found {
		t.Fatal("a failed build left the record of its image")
	}
	asked(t, technology, "fetch "+devGuest+" "+base, "boot "+devGuest, "stop "+devGuest, "delete "+devGuest)
}

// invariant: a build whose base's own login could not be locked makes no image: it leaves no image, no build guest
// and no record of either, so no image keeps a login Spwn did not lock.
func TestABuildWhoseBaseLoginCannotBeLockedMakesNoImage(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i, b := builder(technology, shelf, project{devFile: from(base)})
	b.unsealed = errors.New("lock the password of its user admin: exit 1")
	_, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile})
	failed(t, err, contract.BuildFailed.Code)
	if left, _ := technology.Guests(ctx); len(left) != 0 || len(b.made) != 0 {
		t.Fatalf("a build whose login stayed open left %v, marked %v", left, b.made)
	}
	if _, found, _ := record.Open(own.Store, own.Document, shelf).Get(ctx, "dev"); found {
		t.Fatal("a build whose login stayed open left the record of its image")
	}
}

// invariant: a machine made from an image built here is locked down exactly as one made from a base of its system: an
// image built from a macOS base before it reaches the network, one built from a Linux base, whose login its build
// locked, behind the Mac; an image whose build has not ended is refused, never taken for one that needs none.
func TestAMachineFromABuiltImageIsLockedDownAsItsBaseSystemAsks(t *testing.T) {
	const macBase = "ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:3333333333333333333333333333333333333333333333333333333333333333"
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	technology.Registry(macBase, guests.MacOS)
	i, b := builder(technology, shelf, project{devFile: from(base), "machines/xcode.yaml": from(macBase)})
	if _, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile + " machines/xcode.yaml"}); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(b.sealed, []string{"seal " + devGuest + " linux", "seal build-xcode macos"}) {
		t.Fatalf("logins locked %v; want each build guest's, as its system", b.sealed)
	}
	locks := image.Locks(shelf)
	for name, want := range map[string]bool{"xcode": true, "dev": false, "macos": true} {
		if got, err := locks(ctx, name); got != want || err != nil {
			t.Errorf("Locks(%s) = %v, %v; want %v", name, got, err, want)
		}
	}
	document, err := own.Written(own.Record{Name: "half", Source: base, Machinefile: "machines/half.yaml"})
	if err != nil {
		t.Fatal(err)
	}
	shelf.Plant(own.Store.Name, "half", document)
	if got, err := locks(ctx, "half"); got || code(err) != contract.BuildFailed.Code {
		t.Errorf("Locks of an image whose build has not ended = %v, %v; want %s", got, err, contract.BuildFailed.Code)
	}
}

// invariant: a base named by a tag that moves is refused, nothing is fetched, and no record is left.
func TestABaseNamedByATagIsRefusedAndNothingIsFetched(t *testing.T) {
	technology, ctx := hypervisorfake.New(), context.Background()
	i, b := builder(technology, record.InProcess(), project{devFile: from(tagged)})
	_, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile})
	failed(t, err, contract.Unpinned.Code)
	asked(t, technology)
	if len(b.made) != 0 || len(b.baked) != 0 {
		t.Fatalf("an unpinned base left %v and baked %v", b.made, b.baked)
	}
}

// invariant: a Machinefile that makes no image refuses the whole call before anything runs: one with no
// `vm.image.from`, one whose `vm` says a word a build does not read, one named as an image this build fetches, and
// one no file of the project is.
func TestAMachinefileThatMakesNoImageIsRefusedBeforeAnything(t *testing.T) {
	files := project{
		devFile:               from(base),
		"machines/bare.yaml":  {"plugins": json.RawMessage(`["git"]`)},
		"machines/extra.yaml": {"vm": json.RawMessage(`{"image":{"from":"` + base + `"},"lifetime":"ephemeral"}`)},
		"machines/macos.yaml": from(base),
		"machines/Upper.yaml": from(base),
	}
	for _, file := range []string{"machines/bare.yaml", "machines/extra.yaml", "machines/macos.yaml", "machines/Upper.yaml", "machines/none.yaml"} {
		technology := hypervisorfake.New()
		i, b := builder(technology, record.InProcess(), files)
		_, err := i.Build(context.Background(), contract.BuildInput{Machinefiles: devFile + " " + file})
		if code(err) != contract.NoRecipe.Code {
			t.Errorf("Build of %s = %v; want %s", file, err, contract.NoRecipe.Code)
		}
		if len(technology.Asked()) != 0 || len(b.made) != 0 {
			t.Errorf("Build of %s asked %v and marked %v; want nothing", file, technology.Asked(), b.made)
		}
	}
}

// invariant: a bare build builds again only an image whose guest is gone or whose Machinefile changed, replacing the
// image held before once it is stopped; one current is built by nobody.
func TestABareBuildRebuildsOnlyWhatChanged(t *testing.T) {
	technology, ctx := hypervisorfake.New(), context.Background()
	files := project{devFile: from(base)}
	i, _ := builder(technology, record.InProcess(), files)
	if _, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile}); err != nil {
		t.Fatal(err)
	}
	same, err := i.Build(ctx, contract.BuildInput{})
	if err != nil || len(same.Built) != 0 || !slices.Equal(same.Current, []string{"dev"}) {
		t.Fatalf("a bare build of an unchanged file = %v, %v; want dev current", same, err)
	}
	files[devFile]["plugins"] = json.RawMessage(`["git","node"]`)
	changed, err := i.Build(ctx, contract.BuildInput{})
	if err != nil || !slices.Equal(changed.Built, []string{"dev"}) {
		t.Fatalf("a bare build of a changed file = %v, %v; want dev built", changed, err)
	}
	again := technology.Asked()[5:]
	want := []string{"fetch " + devGuest + " " + base, "boot " + devGuest, "stop " + devGuest, "delete dev", "create dev " + devGuest, "delete " + devGuest}
	if !slices.Equal(again, want) {
		t.Fatalf("the second build asked %q;\nwant %q", again, want)
	}
}

// invariant: a guest made by hand under the build guest's name, or the image's, is never taken: the build is refused,
// and the guest is neither deleted nor marked Spwn's.
func TestAGuestMadeByHandIsNeverTakenByABuild(t *testing.T) {
	for _, name := range []string{devGuest, "dev"} {
		technology := hypervisorfake.New(guests.Guest{Name: name, Disk: 20})
		i, b := builder(technology, record.InProcess(), project{devFile: from(base)})
		if _, err := i.Build(context.Background(), contract.BuildInput{Machinefiles: devFile}); code(err) != contract.HostFailed.Code {
			t.Errorf("Build over a guest %s made by hand = %v; want %s", name, err, contract.HostFailed.Code)
		}
		if len(technology.Asked()) != 0 || len(b.made) != 0 {
			t.Errorf("over %s: asked %v and marked %v; want nothing", name, technology.Asked(), b.made)
		}
	}
}

// value: the names the released Spwn runs a machine of on this Mac, as the builds are handed them.
func holding(names ...string) func(ctx context.Context, name string) (string, error) {
	return func(_ context.Context, name string) (string, error) {
		if slices.Contains(names, name) {
			return "the released Spwn runs a machine of that name on this Mac", nil
		}
		return "", nil
	}
}

// invariant: an image is neither rebuilt nor built under a name the released Spwn runs a machine of, nor through a
// build guest of such a name: the build is refused, naming the released Spwn, before anything is deleted, fetched or
// marked, so the image held before stays whole with its record.
func TestNoImageIsBuiltUnderANameTheReleasedSpwnRuns(t *testing.T) {
	ctx := context.Background()
	for _, held := range []string{"dev", devGuest} {
		technology, shelf, files := hypervisorfake.New(), record.InProcess(), project{devFile: from(base)}
		i, b := builder(technology, shelf, files)
		if _, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile}); err != nil {
			t.Fatal(err)
		}
		files[devFile]["plugins"] = json.RawMessage(`["git","node"]`)
		before := len(technology.Asked())
		store := i.Store.(own.Images)
		store.Builds.Held = holding(held)
		i.Store = store
		_, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile})
		if code(err) != contract.Released.Code || !strings.Contains(err.Error(), "the released Spwn runs a machine of that name") {
			t.Errorf("a rebuild while the released Spwn runs %s = %v; want %s naming it", held, err, contract.Released.Code)
		}
		if asked := technology.Asked()[before:]; len(asked) != 0 || len(b.made) != 0 {
			t.Errorf("while the released Spwn runs %s: asked %q and marked %v; want nothing", held, asked, b.made)
		}
		if _, found, _ := record.Open(own.Store, own.Document, shelf).Get(ctx, "dev"); !found {
			t.Errorf("while the released Spwn runs %s: the image held before lost its record", held)
		}
	}
}

// value: a hypervisor that refuses every make as the name taken, as one beside the released Spwn refuses a name it
// runs a machine of.
type takenOnCreate struct{ hypervisorfake.Hypervisor }

func (takenOnCreate) Create(_ context.Context, name, _ string) (guests.Made, error) {
	return guests.Made{}, guests.Taken.Of(name)
}

// invariant: a build whose image the hypervisor refuses as taken leaves no build guest and no record of it: only a
// build guest whose own name is taken is left where it stands, since that guest is not the build's.
func TestABuildWhoseImageIsTakenLeavesNoBuildGuest(t *testing.T) {
	technology, shelf, ctx := hypervisorfake.New(), record.InProcess(), context.Background()
	i, b := builder(technology, shelf, project{devFile: from(base)})
	store := i.Store.(own.Images)
	opened := takenOnCreate{hypervisorfake.Hypervisor{Technology: technology}}
	store.Open = func(context.Context) (guests.Hypervisor, error) { return opened, nil }
	i.Store = store
	if _, err := i.Build(ctx, contract.BuildInput{Machinefiles: devFile}); err == nil {
		t.Fatal("a build whose image was refused as taken built it")
	}
	if left, _ := technology.Guests(ctx); len(left) != 0 {
		t.Fatalf("a build whose image was refused as taken left %v", left)
	}
	if len(b.made) != 0 {
		t.Fatalf("it left the record of its build guest: %v", b.made)
	}
}

// invariant: while the released Spwn keeps the images of this Mac, a build is refused and no file is read.
func TestABuildIsRefusedWhileTheImagesAreTheReleasedSpwns(t *testing.T) {
	i := application.Images{Known: domain.Fetched, Store: own.Released{}}
	_, err := i.Build(context.Background(), contract.BuildInput{Machinefiles: devFile})
	failed(t, err, contract.Released.Code)
}

// value: the key that installs plugins, as the key `vm` is handed it: each list it is asked to install is kept, and
// it answers one step per plugin, carried out by an act it counts.
type installs struct {
	asked   []string
	gone    [][]string
	carried int
}

func (i *installs) key() extension.Key {
	return extension.Key{Name: "plugins", Prepare: func(_ context.Context, _ extension.Machine, wanted json.RawMessage, gone []string) (extension.Prepared, error) {
		i.asked, i.gone = append(i.asked, string(wanted)), append(i.gone, gone)
		var names []string
		if err := json.Unmarshal(wanted, &names); err != nil {
			return extension.Prepared{}, err
		}
		prepared := extension.Prepared{Carry: func(context.Context, extension.AsRoot) ([]extension.Carried, error) {
			i.carried++
			return nil, nil
		}}
		for _, name := range names {
			prepared.Steps = append(prepared.Steps, extension.Writes("install "+name, []string{"apt-get", "install", "-y", name}).AsRoot())
		}
		return prepared, nil
	}}
}

// invariant: the key `vm` of a Machinefile is planned in the image phase, and what `vm.image.bake` lists is handed,
// exactly, to the key that installs plugins, which carries it out through its own path; nothing is handed to take
// back. A file that bakes nothing plans no step, and asks that key nothing.
func TestTheKeyVMBakesThroughTheKeyThatInstallsPlugins(t *testing.T) {
	installer := &installs{}
	vm := image.KeyOf(installer.key())
	if vm.Phase != extension.PhaseImage || vm.Prepare == nil {
		t.Fatalf("the key vm is planned in phase %q, carrying out its own steps %v; want the image phase, carried by its owner", vm.Phase, vm.Prepare != nil)
	}
	baking := json.RawMessage(`{"image":{"from":"` + base + `","bake":["git","mise"]}}`)
	if err := vm.Accepts(baking); err != nil {
		t.Fatalf("Accepts(vm.image.bake) = %v", err)
	}
	prepared, err := vm.Prepare(context.Background(), nil, baking, []string{"node"})
	if err != nil || len(prepared.Steps) != 2 || prepared.Carry == nil {
		t.Fatalf("Prepare = %+v, %v; want the two installs of the plugins key, and its act", prepared, err)
	}
	if !slices.Equal(installer.asked, []string{`["git","mise"]`}) || len(installer.gone[0]) != 0 {
		t.Fatalf("the plugins key was asked %q, to take back %q; want git and mise, and nothing", installer.asked, installer.gone)
	}
	if _, err := prepared.Carry(context.Background(), nil); err != nil || installer.carried != 1 {
		t.Fatalf("the act carried %d times, %v; want the plugins key's own act, once", installer.carried, err)
	}
	none, err := vm.Prepare(context.Background(), nil, from(base)["vm"], nil)
	if err != nil || len(none.Steps) != 0 || len(installer.asked) != 1 {
		t.Fatalf("a file that bakes nothing: %+v, %v, the plugins key asked %q", none, err, installer.asked)
	}
	if _, err := image.KeyOf(extension.Key{Name: "plugins"}).Prepare(context.Background(), nil, baking, nil); err == nil {
		t.Fatal("a bake with no key to install it was planned")
	}
}

// invariant: a word of `vm` the released Spwn read and a Machinefile no longer says is refused by its name, with what
// says it now; any other word a build does not read is refused too.
func TestTheRetiredWordsOfVMAreRefusedWithWhatToWriteInstead(t *testing.T) {
	vm := image.KeyOf(extension.Key{})
	for word, instead := range map[string]string{
		`"resources":{"cpus":4}`:      "machines create --cpus",
		`"lifetime":"ephemeral"`:      "machines create --ephemeral",
		`"network":"nat"`:             "machines create --network",
		`"disk":"20G"`:                "unknown field",
		`"image":{"run":["x"]},"z":1`: "unknown field",
	} {
		document := json.RawMessage(`{"image":{"from":"` + base + `"},` + word + `}`)
		if strings.HasPrefix(word, `"image"`) {
			document = json.RawMessage(`{` + word + `}`)
		}
		err := vm.Accepts(document)
		if err == nil || !strings.Contains(err.Error(), instead) {
			t.Errorf("Accepts(%s) = %v; want a refusal that says %q", word, err, instead)
		}
	}
}
