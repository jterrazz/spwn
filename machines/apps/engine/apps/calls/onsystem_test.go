package calls_test

import (
	"context"
	"slices"
	"testing"
	"testing/fstest"

	"github.com/jterrazz/studio-station/apps/engine/apps"
	"github.com/jterrazz/studio-station/apps/engine/apps/adapter/fake"
	"github.com/jterrazz/studio-station/apps/engine/apps/calls"
	"github.com/jterrazz/studio-station/apps/engine/apps/contract"
	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
)

// value: an apt installer that records the package lists it is asked to
// install, then installs them as the fake does.
type listed struct {
	*fake.Installer
	ran [][]string
}

func (l *listed) Install(ctx context.Context, installs []catalog.Install, logs contract.Logs) error {
	for _, in := range installs {
		if a, ok := in.(catalog.AptInstall); ok {
			l.ran = append(l.ran, a.Packages)
		}
	}
	return l.Installer.Install(ctx, installs, logs)
}

type quiet struct{}

func (quiet) Step(string, string) {}
func (quiet) Done(string, error)  {}

var _ call.Progress = quiet{}

func TestAnInstallRunsTheAptListOfTheMethodThePlanChoosesOnThatSystem(t *testing.T) {
	fsys := fstest.MapFS{
		"packages/git/viewer.yaml":  {Data: []byte("package: station.package/v1\nkind: app\nname: viewer\ndescription: d\nprovides: [viewer]\nmethods:\n    - os: ubuntu\n      version: '22.04'\n      needs: [sudo]\n      requires: [xserver]\n      apt: {packages: [viewer-x, xauth]}\n    - os: ubuntu\n      version: '24.04'\n      needs: [sudo]\n      apt: {packages: [viewer]}\n")},
		"packages/git/xserver.yaml": {Data: []byte("package: station.package/v1\nkind: app\nname: xserver\ndescription: d\nmethods:\n    - family: debian\n      needs: [sudo]\n      apt: {packages: [xserver]}\n")},
	}
	cat, err := catalog.Load(fsys, "packages")
	if err != nil {
		t.Fatal(err)
	}
	for version, want := range map[string][][]string{"24.04": {{"viewer"}}, "22.04": {{"xserver"}, {"viewer-x", "xauth"}}} {
		t.Run(version, func(t *testing.T) {
			apt := &listed{Installer: fake.New(catalog.MethodApt, &fake.State{Installed: map[string]string{}})}
			sys := catalog.System{OS: catalog.OSUbuntu, Version: version, Arch: catalog.ArchARM64, Machine: catalog.RoleWorkspace}
			shelf := calls.NewShelf(machine{}, cat, nil, calls.ShelfOptions{ThisMachine: catalog.Linux, System: sys, Root: "/", Installers: contract.Installers{catalog.MethodApt: apt}})
			if _, err := shelf.Install(context.Background(), apps.InstallRequest{Names: []string{"viewer"}}, quiet{}); err != nil {
				t.Fatalf("install: %v", err)
			}
			if !slices.EqualFunc(apt.ran, want, slices.Equal[[]string]) {
				t.Errorf("viewer on Ubuntu %s ran apt with %v, want %v", version, apt.ran, want)
			}
		})
	}
}
