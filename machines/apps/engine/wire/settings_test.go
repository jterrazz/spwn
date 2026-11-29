package wire

import (
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/platform/local/localtest"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingscontract "github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

func TestASettingWritesNothingInStationsOwnFolderWhereXDGMovesIt(t *testing.T) {
	for _, root := range []string{"XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME"} {
		home := t.TempDir()
		vars := map[string]string{root: home + "/xdg"}
		system := localtest.Mac(localtest.NewRunner(t), localtest.NewFS(), localtest.Env{HomeDir: home, OS: "darwin"}, localtest.NewNet(), &localtest.Clock{})
		appliers := settingscontract.NewAppliers(settingAppliers(machine{sys: system, vars: vars, paths: pathsOf(home, vars), stores: &stores{}}, nil)...)
		for _, mode := range []catalog.WriteMode{catalog.WriteFile, catalog.WriteMerge} {
			it := catalog.Setting{Name: "fmt", Effect: catalog.Dotfiles{Mode: mode, Files: []catalog.Copy{{From: "pkg/x.json", To: "~/xdg/station/x.json"}}}}
			applier, ok := appliers.For(it)
			if !ok {
				t.Fatalf("%s: no applier", mode)
			}
			if _, err := applier.Apply(t.Context(), it, nil, settings.Write{}); err == nil || !strings.Contains(err.Error(), "station's own") {
				t.Errorf("%s %s: Apply: %v; want ~/xdg/station refused as station's own", root, mode, err)
			}
		}
	}
}

func TestEverySettingOfTheCatalogueIsWrittenByAnApplierOnARealMac(t *testing.T) {
	system := localtest.Mac(localtest.NewRunner(t), localtest.NewFS(), localtest.Env{HomeDir: "/home/u", OS: "darwin"}, localtest.NewNet(), &localtest.Clock{})

	appliers := settingscontract.NewAppliers(settingAppliers(machine{sys: system, vars: map[string]string{}, stores: &stores{}}, nil)...)

	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	for _, it := range c.Settings {
		if _, ok := appliers.For(it); !ok {
			t.Errorf("%s: its effect %v is written by no Applier", it.Name, it.Effect)
		}
	}
}

func TestEverySettingOfTheCatalogueThatWritesFilesWritesOnlyTheFilesItDeclares(t *testing.T) {
	home := "/home/u"
	run := localtest.NewRunner(t)
	system := localtest.Mac(run, localtest.NewFS(), localtest.Env{HomeDir: home, OS: "darwin"}, localtest.NewNet(), &localtest.Clock{})
	m := machine{sys: system, vars: map[string]string{}, paths: pathsOf(home, map[string]string{}), stores: &stores{}}
	seen := &written{}
	appliers := settingscontract.NewAppliers(settingAppliers(m, seen)...)
	c, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	for _, it := range c.Settings {
		if d, ok := it.Effect.(catalog.Dotfiles); ok && len(d.Reload) > 0 {
			args := make([]string, len(d.Reload))
			for i, a := range d.Reload {
				args[i] = strings.Replace(a, "~/", home+"/", 1)
			}
			run.On(args[0], args[1:]...)
		}
	}

	wrote := 0
	for _, it := range c.Settings {
		switch it.Effect.Kind() {
		case catalog.EffectTouch, catalog.EffectDotfile, catalog.EffectGitAliases, catalog.EffectShell:
		default:
			continue
		}
		applier, _ := appliers.For(it)
		since, before := m.watching(seen)(), seen.mark()
		_, _ = applier.Apply(t.Context(), it, nil, settings.Write{})
		wrote += seen.mark() - before
		declared := make([]string, 0, len(it.Files()))
		for _, f := range it.Files() {
			declared = append(declared, f.Path)
		}
		if undeclared := since(declared); len(undeclared) > 0 {
			t.Errorf("%s wrote %v, which its package does not declare (%v)", it.Name, undeclared, declared)
		}
	}
	if wrote == 0 {
		t.Fatal("no setting wrote a file: the witness saw nothing")
	}
}

func TestAWitnessNamesEveryFileWrittenThatNoDeclaredPathHolds(t *testing.T) {
	home := "/home/u"
	system := localtest.Mac(localtest.NewRunner(t), localtest.NewFS(), localtest.Env{HomeDir: home, OS: "darwin"}, localtest.NewNet(), &localtest.Clock{})
	m := machine{sys: system, vars: map[string]string{}, paths: pathsOf(home, map[string]string{}), stores: &stores{}}
	seen := &written{}
	files := m.settingFiles(seen)
	if err := files.WriteFile(home+"/.early", nil, 0o600); err != nil {
		t.Fatal(err)
	}

	since := m.watching(seen)()
	for _, at := range []string{home + "/.zshrc", home + "/.bashrc", home + "/.config/units/a.service", m.paths.State + "/record.json"} {
		if err := files.WriteFile(at, nil, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	if err := files.Replace(home+"/.zshenv", nil, 0o600); err != nil {
		t.Fatal(err)
	}

	got := since([]string{"~/.zshrc", "~/.config/units/*.service"})
	if want := []string{"~/.bashrc", "~/.zshenv"}; !slices.Equal(got, want) {
		t.Fatalf("undeclared: %v; want %v: the files written since the watch began that no declared path holds, Machines' own folder apart", got, want)
	}
}
