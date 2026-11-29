package wire

import (
	"context"
	"io/fs"
	"path"
	"path/filepath"
	"slices"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/authorizedkeys"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/gitaliases"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/zshblock"

	"github.com/spf13/cobra"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call/lanes"
	pagesettings "github.com/jterrazz/studio-station/apps/engine/pages/settings"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingsdefaults "github.com/jterrazz/studio-station/apps/engine/settings/adapter/defaults"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/dotfile"
	settingsgh "github.com/jterrazz/studio-station/apps/engine/settings/adapter/gh"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/git"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/macos"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/neversleeps"
	settingstailscale "github.com/jterrazz/studio-station/apps/engine/settings/adapter/tailscale"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/touch"
	settingscalls "github.com/jterrazz/studio-station/apps/engine/settings/calls"
	settingscontract "github.com/jterrazz/studio-station/apps/engine/settings/contract"
	"github.com/jterrazz/studio-station/apps/engine/setup"
	"github.com/jterrazz/studio-station/apps/engine/surface/cli/kit"
	settingscmd "github.com/jterrazz/studio-station/apps/engine/surface/cli/settings"
	settingsapply "github.com/jterrazz/studio-station/apps/engine/surface/cli/settings/apply"
	settingsdiff "github.com/jterrazz/studio-station/apps/engine/surface/cli/settings/diff"
	settingsoff "github.com/jterrazz/studio-station/apps/engine/surface/cli/settings/off"
)

func settingsCommand(env kit.Env, m machine) *cobra.Command {
	all := func() []string {
		out := make([]string, 0, len(m.cat.Settings))
		for _, it := range m.cat.Settings {
			out = append(out, it.Name)
		}
		return out
	}
	children := func() []*cobra.Command {
		return []*cobra.Command{
			settingsdiff.Command(settingsdiff.Deps{Names: all, ThisMachine: m.where}, env),
			settingsapply.Command(settingsapply.Deps{Catalog: m.cat, Names: all, ThisMachine: m.where, Now: m.sys.Clock.Now}, env),
			settingsoff.Command(settingsoff.Deps{Names: all, ThisMachine: m.where, Also: func(names []string) []string { return m.pauses(env, names) }}, env),
		}
	}
	return settingscmd.Command(settingscmd.Deps{Names: all, ThisMachine: m.where, Now: m.sys.Clock.Now, Label: m.label, Setting: m.cat.Setting}, env, children()...)
}

// value: a package's values asked in a form at the owner's terminal.
type settingsAsk struct {
	settings *settingscalls.Catalogue
	ask      kit.Asker
}

func (a settingsAsk) Values(it catalog.Setting) (map[string]string, error) {
	return askInputs(a.ask, it.Name, it.Inputs, a.settings.Defaults(it.Name))
}

func settingsOf(m machine) *settingscalls.Catalogue {
	// invariant: every story is a check of what a setting writes: in a
	// world, its appliers write through witnessed files, and an apply that
	// wrote a file its package does not declare fails as that.
	var seen *written
	var watch func() func([]string) []string
	if m.world != nil {
		seen = &written{}
		watch = m.watching(seen)
	}
	return settingscalls.NewCatalogue(m.cat.Settings, settingscalls.CatalogueOptions{
		ThisMachine: m.kind,
		Admin:       m.sys.Env.Euid() == 0,
		Has:         m.has,
		HeldBy:      m.cat.HeldBy,
		Laptop:      m.profile.Caps.Battery,
		Defaults:    settingsDefaults(m),
		Appliers:    settingAppliers(m, seen),
		Watch:       watch,
		Off: func(setting string) bool {
			names, _ := settingscontract.OffHere(m.stores.prefs).Get()
			return slices.Contains(names, setting)
		},
		Applied: func(ctx context.Context, setting string) *settings.Applied {
			if m.stores.applied == nil {
				return nil
			}
			a, err := m.stores.applied.Get(ctx, setting)
			if err != nil {
				return nil
			}
			return &a
		},
	})
}

// value: station's own folders on this run, where its XDG variables put
// them.
func stationsOwn(p setup.Paths) []string {
	return slices.DeleteFunc([]string{p.Prefs, p.Data, p.State, p.Cache}, func(dir string) bool { return dir == "" })
}

// value: what fills the slot settings.effect in this program, one line
// each: beside its adapter and its package document, the line is all that
// names an effect.
// invariant: building one reads and runs nothing: a world builds each for
// its key alone, and answers that key with a fake.
func (m machine) effects() []settingscontract.Applier {
	return []settingscontract.Applier{
		git.NewSigning(m.sys.Run, m.stores.identity()),
	}
}

// value: the Applier of every effect of the catalogue on this machine; in
// a world, every procedure is a fake over the Mac's slice: no world runs a
// procedure of the real machine.
func settingAppliers(m machine, seen *written) []settingscontract.Applier {
	// invariant: "dotfiles" is the embedded root, so Sub cannot fail.
	files, _ := fs.Sub(catalog.DotfilesFS, "dotfiles")
	// invariant: every Applier that writes a file through the machine's
	// files writes it through these, so a witness sees each.
	fsys := m.settingFiles(seen)
	zshrc := m.zshrc()
	zshrc.fs = fsys
	appliers := []settingscontract.Applier{
		touch.New(fsys, m.sys.Env.Home(), filepath.Join(m.paths.State, "touched")),
		gitaliases.New(fsys, m.sys.Env.Home()),
		zshblock.New(zshrc, zshblock.Options{Home: m.sys.Env.Home(), OS: machineOf(m.profile).System.OS, Arch: machineOf(m.profile).System.Arch}),
		dotfile.New(lockable{fsys}, m.sys.Run, dotfile.Options{Home: m.sys.Env.Home(), Ours: files, Record: filepath.Join(m.paths.State, "merged.json"), Own: stationsOwn(m.paths)}),
		neversleeps.New(m.stores.neverSleeps()),
	}
	// invariant: a world's files are the run's own: none is given away.
	var run *local.Owner
	if m.world != nil {
		self := local.Self()
		run = &self
	}
	appliers = append(appliers, authorizedkeys.New(m.sys.FS, local.Beneath{}, authorizedkeys.Options{
		Root: m.systemRoot(), Record: path.Join("/", m.systemRoot(), authorizedkeys.Record), Run: run,
		Lock: path.Join("/", m.systemRoot(), authorizedkeys.Lock), Take: m.sys.ExclusiveWithin,
	}))
	if m.world != nil {
		return append(appliers, m.world.procedureAppliers(m.effects())...)
	}
	mac := macos.NewMac(m.sys.Run, m.sys.FS, macos.MacOptions{
		Home:             m.sys.Env.Home(),
		DNSProfile:       filepath.Join(m.paths.State, "dns", "quad9-dns.mobileconfig"),
		BackupExclusions: []string{m.paths.Roots.Cache, m.hypervisorHome()},
		Jobs:             m.jobs(settingscalls.ReadBudget),
		Identity:         m.stores.identity(),
		SSHLock:          filepath.Join(m.paths.State, "ssh.lock"),
	})
	appliers = append(appliers, mac.Appliers()...)
	appliers = append(appliers, settingsdefaults.NewDock(m.sys.Run)...)
	appliers = append(appliers, m.effects()...)
	return append(appliers,
		git.NewIdentity(m.sys.Run),
		settingsgh.NewLogin(m.sys.Run, m.sharedRead()),
		settingstailscale.New(m.sys.FS, settingstailscale.Options{
			Bin: m.paths.Bin, Shown: m.expander().Display(filepath.Join(m.paths.Bin, catalog.TailnetCLI)),
			AppStoreCLI: m.tailnetCLI().AppStoreCLI, LookPath: m.sys.Run.LookPath,
		}),
	)
}

// value: the app is installed here: its program, or a command it provides
// (herdr-core's hc), is on the PATH, or its bundle is in /Applications (the
// App Store Tailscale puts no program on any PATH).
func (m machine) has(app string) bool {
	if _, ok := m.sys.Run.LookPath(app); ok {
		return true
	}
	t, known := m.cat.App(app)
	for _, name := range t.Provides {
		if _, ok := m.sys.Run.LookPath(name); ok {
			return true
		}
	}
	if known && t.Bundle != "" {
		_, err := m.sys.FS.Stat(path.Join("/", m.systemRoot(), "Applications", t.Bundle+".app"))
		return err == nil
	}
	return false
}

// value: a read run once per run of the shared pool, whoever asks it.
func (m machine) sharedRead() settingsgh.Read {
	if m.pool == nil {
		return nil
	}
	return func(ctx context.Context, c local.Cmd) (local.Output, error) {
		return lanes.Shared(ctx, m.pool, lanes.Command(c.Name, c.Args), func(ctx context.Context) (local.Output, error) { return m.sys.Run.Output(ctx, c) })
	}
}

func settingsDefaults(m machine) map[string]map[string]string {
	defaults := map[string]map[string]string{}
	for _, it := range m.cat.Settings {
		for _, in := range it.Inputs {
			if v := strings.TrimSpace(m.vars[in.DefaultEnv]); in.DefaultEnv != "" && v != "" {
				if defaults[it.Name] == nil {
					defaults[it.Name] = map[string]string{}
				}
				defaults[it.Name][in.Name] = v
			}
		}
	}
	return defaults
}

func askInputs(ask kit.Asker, name string, inputs []catalog.Input, defaults map[string]string) (map[string]string, error) {
	// invariant: a secret answered blank takes its default, the one the form
	// never carries.
	values, err := ask.Form(pagesettings.InputsForm(name, inputs, defaults))
	if err != nil {
		return nil, err
	}
	for _, in := range inputs {
		if in.Kind == catalog.InputPassword && values[in.Name] == "" && defaults[in.Name] != "" {
			if values == nil {
				values = map[string]string{}
			}
			values[in.Name] = defaults[in.Name]
		}
	}
	return values, nil
}
