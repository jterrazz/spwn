package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"testing"
	"time"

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
// Spwn's by its record when its phase ran.
type built struct {
	made   map[string]string
	baked  []string
	marked []bool
	fail   error
}

func (b *built) builds() own.Builds {
	return own.Builds{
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
	b := &built{made: map[string]string{}}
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
		"machines/extra.yaml": {"vm": json.RawMessage(`{"image":{"from":"` + base + `","bake":["node"]}}`)},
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

// invariant: while the released Spwn keeps the images of this Mac, a build is refused and no file is read.
func TestABuildIsRefusedWhileTheImagesAreTheReleasedSpwns(t *testing.T) {
	i := application.Images{Known: domain.Fetched, Store: own.Released{}}
	_, err := i.Build(context.Background(), contract.BuildInput{Machinefiles: devFile})
	failed(t, err, contract.Released.Code)
}

// invariant: the key `vm` of a Machinefile reads `image.from` alone, and plans no step on a machine.
func TestTheKeyVMReadsTheBaseAloneAndPlansNoStep(t *testing.T) {
	if err := image.Key.Accepts(from(base)["vm"]); err != nil {
		t.Fatalf("Accepts(vm.image.from) = %v", err)
	}
	if err := image.Key.Accepts(json.RawMessage(`{"image":{"from":"` + base + `"},"lifetime":"ephemeral"}`)); err == nil {
		t.Fatal("a word of vm a build does not read was accepted")
	}
	steps, err := image.Key.Plan(context.Background(), nil, from(base)["vm"])
	if err != nil || len(steps) != 0 || image.Key.Phase != "image" {
		t.Fatalf("Plan = %v, %v in phase %s; want no step, in the image phase", steps, err, image.Key.Phase)
	}
}
