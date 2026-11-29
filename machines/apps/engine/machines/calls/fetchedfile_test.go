package calls_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	coremachine "github.com/jterrazz/studio-station/apps/engine/core/machine"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	machinesfake "github.com/jterrazz/studio-station/apps/engine/machines/adapter/fake"
	machines "github.com/jterrazz/studio-station/apps/engine/machines/calls"
	machinescontract "github.com/jterrazz/studio-station/apps/engine/machines/contract"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

type fileTemplates map[string]model.Template

func (f fileTemplates) Template(_ context.Context, name string) (model.Template, error) {
	t, ok := f[name]
	if !ok {
		return model.Template{}, errors.New("no Machinefile named " + name)
	}
	return t, nil
}

func (fileTemplates) Drift(context.Context, string, string) ([]string, error) { return nil, nil }

func madeFromFiles(t *testing.T, files fileTemplates, records ...model.Record) *machines.Machinist {
	t.Helper()
	builtin, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	w := &world.World{ThisMac: "mac"}
	prefs := memoryPrefs{}
	p := machines.Prefs{Name: setupcontract.Name(prefs), Macs: machinescontract.Macs(prefs)}
	if err := p.Name.Set("mac"); err != nil {
		t.Fatal(err)
	}
	store := machinesfake.StoreOf(w, "mac")
	for _, r := range records {
		if err := store.Put(t.Context(), r); err != nil {
			t.Fatal(err)
		}
	}
	return machines.New(&stillMac{at: time.Date(2026, 11, 29, 10, 0, 0, 0, time.UTC)}, machinesfake.HypervisorOf(w, "mac", "hypervisor", nil), p, store, noTailnet{}, &images{built: true}, &idleEngine{}, nil, machines.Options{
		ThisMachine: catalog.Mac, Images: builtin.Images, Templates: files, User: macAccount,
		Hardware: func(context.Context) coremachine.Hardware { return coremachine.Hardware{Memory: 16 << 30, CPUs: 8} },
	})
}

// invariant: a macOS Machinefile is made of the fetched image whose pinned
// digest is its `vm.image.from`, under that image's own name; any other
// reference is refused, naming the image a file of its system extends.
func TestAMacOSMachinefileIsItsFetchedImageByItsPinAlone(t *testing.T) {
	builtin, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	macos, _ := builtin.Image(catalog.MacOSImage)
	linux, _ := builtin.Image(catalog.LinuxImage)
	if !catalog.PinnedByDigest(macos.Upstream) || linux.Upstream == "" {
		t.Fatalf("the built-in table names the upstreams %q and %q; want base-macos's pinned by digest and base-ubuntu's", macos.Upstream, linux.Upstream)
	}
	repo, _, _ := strings.Cut(macos.Upstream, "@")
	refused := map[string]string{
		"another-digest": repo + "@sha256:" + strings.Repeat("0", 64),
		"a-tag":          repo + ":latest",
		"no-digest":      repo,
		"a-linux-disk":   linux.Upstream,
		"upper-case":     strings.ToUpper(macos.Upstream),
		"a-longer-pin":   macos.Upstream + "0",
	}
	files := fileTemplates{"studio-macos": {Name: "studio-macos", OS: catalog.OSMacOS, From: macos.Upstream, Size: model.Resources{CPUs: 6}}}
	for name, from := range refused {
		files[name] = model.Template{Name: name, OS: catalog.OSMacOS, From: from}
	}
	m := madeFromFiles(t, files)

	made, err := m.Unasked(t.Context(), "studio-macos")
	if err != nil {
		t.Fatal(err)
	}
	if made.Request.Image != catalog.MacOSImage || made.Request.From != "studio-macos" || made.Kind != catalog.MacOS || made.Request.Size.CPUs != 6 {
		t.Errorf("studio-macos is made of %q from %q, a %s with %d CPUs; want base-macos from studio-macos, macOS, sized by the file", made.Request.Image, made.Request.From, made.Kind, made.Request.Size.CPUs)
	}
	for name := range refused {
		_, err := m.Unasked(t.Context(), name)
		var unknown *model.UnknownImageError
		if !errors.As(err, &unknown) || unknown.Image != name || unknown.Extends != catalog.MacOSImage {
			t.Errorf("%s (%s) came back %v; want it refused as an unknown image that extends base-macos", name, files[name].From, err)
		}
	}
}

// invariant: what locks a VM made from a macOS Machinefile is read from the
// built-in image its record names: a file gone since owes the same lockdown.
func TestAVMOfAMacOSMachinefileOwesItsLockdownWithoutItsFile(t *testing.T) {
	m := madeFromFiles(t, fileTemplates{}, model.Record{Name: "mac", Image: catalog.MacOSImage, Template: "gone", Lifetime: model.Persistent, MemoryBytes: 8 << 30, User: catalog.UpstreamLogin.User})
	owed, err := m.OwesLockdown(t.Context(), "mac")
	if err != nil || !owed {
		t.Errorf("a VM whose Machinefile is gone owes its lockdown %v, %v; want it owed, read from its image", owed, err)
	}
	locks, err := m.Locks(t.Context(), "mac")
	if err != nil || !locks {
		t.Errorf("a VM whose Machinefile is gone locks %v, %v; want it locked by its image", locks, err)
	}
}
