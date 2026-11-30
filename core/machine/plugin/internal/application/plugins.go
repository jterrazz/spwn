package application

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/step"
	"spwn.sh/core/machine/plugin/contract"
	"spwn.sh/core/machine/plugin/internal/application/gateway"
	"spwn.sh/core/machine/plugin/internal/domain"
	"spwn.sh/core/plugin"
)

type Plugins struct {
	Library gateway.Library
	Records gateway.Records
	Root    gateway.Root
	// value: whether a program reaches root by itself, as `core/engine/system` judges it for the engine's own steps.
	Escalates func(program string) bool
	// value: the words of a step that is no admin step, confined on a Mac by `core/engine/system` so that nothing it
	// starts reaches root or draws a password dialog.
	Confine func(argv []string) []string
}

// value: one step of a plan, with the plugin it is for, and whether its last word is the body of a script fetched
// from its address, which is data the guard does not read as words.
type act struct {
	plugin  string
	step    step.Step
	fetched bool
}

// value: a plugin of a plan, read: its manifest, and the method chosen for the machine, when it has an app.
type chosen struct {
	name     string
	manifest plugin.Manifest
	method   plugin.Method
	app      bool
}

func (p Plugins) List(ctx context.Context, machine extension.Machine, _ contract.ListInput) (contract.Carries, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return contract.Carries{}, err
	}
	carries := contract.Carries{Machine: machine.Name(), Plugins: []contract.Carried{}}
	for _, record := range records {
		carries.Plugins = append(carries.Plugins, contract.Carried{Plugin: record.Plugin, Way: record.Way, Names: record.Names, Added: record.Added})
	}
	return carries, nil
}

func (p Plugins) Show(ctx context.Context, machine extension.Machine, in contract.ShowInput) (contract.Shown, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return contract.Shown{}, err
	}
	read, err := p.read(ctx, machine, []string{in.Plugin}, false)
	if err != nil {
		return contract.Shown{}, err
	}
	one := read[len(read)-1]
	shown := contract.Shown{Plugin: one.name, Summary: one.manifest.Summary, Requires: append([]string{}, one.manifest.Requires...), Names: []string{}, Added: []string{}}
	if one.app {
		shown.Way = domain.Way(one.method)
	}
	if at := slices.IndexFunc(records, func(r contract.Install) bool { return r.Plugin == one.name }); at >= 0 {
		shown.Installed, shown.Way, shown.Names, shown.Added = true, records[at].Way, records[at].Names, records[at].Added
	}
	return shown, nil
}

// invariant: an install reads every record of the machine first, and one it cannot read refuses it before anything
// runs. The plan, each plugin after what it requires, is whole before any step runs; one with a step whose writes
// cannot be said runs only on the owner's word. The record of each app is written before its manager runs, and the
// machine is read again after it ran, however it ended: the record keeps what the machine holds then. A record keeps
// the digest of the app it ran, and a script fetched from its address the digest of the body it ran: a recorded plugin
// whose app or body changed since refuses the plan unless the owner named it again, which runs the new app over the
// record, by the same way, and keeps what both added. A script's record is kept only once its script ran to its end.
func (p Plugins) Install(ctx context.Context, machine extension.Machine, in contract.PluginsInput) (contract.Changed, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return contract.Changed{}, err
	}
	acts, begun, _, err := p.installs(ctx, machine, records, strings.Fields(in.Plugins), strings.Fields(in.Plugins))
	if err != nil {
		return contract.Changed{}, err
	}
	if err := asked(ctx, acts); err != nil {
		return contract.Changed{}, err
	}
	for _, record := range begun {
		if err := p.Records.Put(ctx, record); err != nil {
			return contract.Changed{}, contract.RecordUnwritten.Because(record.Plugin, err)
		}
	}
	changed, ran := p.run(ctx, machine, acts)
	if err := p.settle(ctx, machine, begun, false, finished(acts, changed)); err != nil && ran == nil {
		ran = err
	}
	return changed, ran
}

// invariant: the steps of an install of the plugins wanted and of what they require, each after what it requires, and
// the record each begins, read against the records of the machine: a recorded plugin whose app or fetched body is the
// one it ran plans nothing, and one whose app or body changed since refuses the whole plan unless named holds it. The
// names answered last are every plugin read, the ones required included.
func (p Plugins) installs(ctx context.Context, machine extension.Machine, records []contract.Install, wanted, named []string) ([]act, []contract.Install, []string, error) {
	read, err := p.read(ctx, machine, wanted, true)
	if err != nil {
		return nil, nil, nil, err
	}
	var acts []act
	var begun []contract.Install
	var needed []string
	for _, one := range read {
		needed = append(needed, one.name)
		if !one.app {
			continue
		}
		source, way := domain.Source(*one.manifest.App), domain.Way(one.method)
		fetched, digest := "", ""
		if way == "script" && one.method.Script.Run == "" {
			fetched, digest, err = p.fetch(ctx, machine, one.name, one.method.Script.URL)
			if err != nil {
				return nil, nil, nil, err
			}
		}
		at := slices.IndexFunc(records, func(r contract.Install) bool { return r.Plugin == one.name })
		switch {
		case at >= 0 && records[at].Source == source && records[at].Body == digest:
			continue
		case at >= 0 && !slices.Contains(named, one.name):
			return nil, nil, nil, contract.SourceChanged.Of(one.name)
		case at >= 0 && records[at].Way != way:
			return nil, nil, nil, contract.SourceChanged.Of(one.name + ": it now installs by " + way)
		}
		for _, s := range domain.Installs(one.name, *one.manifest.App, one.method, fetched) {
			acts = append(acts, act{plugin: one.name, step: s, fetched: fetched != ""})
		}
		if way == "script" {
			begun = append(begun, contract.Install{Machine: machine.Name(), Plugin: one.name, Way: way, Names: []string{domain.Asked(*one.method.Script)}, Added: []string{}, Source: source, Body: digest})
		} else if names := domain.Names(one.method); len(names) > 0 {
			held, err := p.held(ctx, machine, way)
			if err != nil {
				return nil, nil, nil, err
			}
			record := domain.Begin(one.name, names, held)
			if at >= 0 {
				record = domain.Again(domain.Record{Plugin: one.name, Names: records[at].Names, Added: records[at].Added}, record)
			}
			begun = append(begun, contract.Install{Machine: machine.Name(), Plugin: one.name, Way: way, Names: record.Names, Added: record.Added, Source: source})
		}
	}
	return acts, begun, needed, nil
}

// invariant: an update runs the manager of each record again, for the names it holds, and keeps its record as it is;
// a record whose app changed since its install, or whose script's body is no longer the one it ran, refuses the update
// before anything runs.
func (p Plugins) Update(ctx context.Context, machine extension.Machine, in contract.UpdateInput) (contract.Changed, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return contract.Changed{}, err
	}
	only := strings.Fields(in.Plugins)
	var acts []act
	for _, record := range records {
		if len(only) > 0 && !slices.Contains(only, record.Plugin) || in.Manager != "" && domain.Manager(record.Way) != in.Manager {
			continue
		}
		read, err := p.read(ctx, machine, []string{record.Plugin}, false)
		if err != nil {
			return contract.Changed{}, err
		}
		one := read[len(read)-1]
		if !one.app {
			continue
		}
		if domain.Source(*one.manifest.App) != record.Source {
			return contract.Changed{}, contract.SourceChanged.Of(record.Plugin)
		}
		if record.Way == "script" && one.method.Script != nil && one.method.Script.Run == "" {
			_, digest, err := p.fetch(ctx, machine, record.Plugin, one.method.Script.URL)
			switch {
			case err != nil:
				return contract.Changed{}, err
			case digest != record.Body:
				return contract.Changed{}, contract.SourceChanged.Of(record.Plugin + ": the body of its script changed")
			}
		}
		for _, s := range domain.Updates(one.name, *one.manifest.App, one.method, record.Names) {
			acts = append(acts, act{plugin: one.name, step: s})
		}
	}
	return p.run(ctx, machine, acts)
}

// invariant: a removal reads every record of the machine first, and one it cannot read refuses it before anything
// runs. It takes only what the plugin's record says its install added, of that only what the machine holds and no
// other record holds, and reads the manager's simulation first: one that would remove any other program refuses it
// before anything runs. Its record then keeps only what the machine still holds.
func (p Plugins) Remove(ctx context.Context, machine extension.Machine, in contract.PluginsInput) (contract.Changed, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return contract.Changed{}, err
	}
	for _, name := range strings.Fields(in.Plugins) {
		if !slices.ContainsFunc(records, func(r contract.Install) bool { return r.Plugin == name }) {
			return contract.Changed{}, contract.NotInstalled.Of(name)
		}
	}
	acts, removing, err := p.removals(ctx, machine, records, strings.Fields(in.Plugins))
	if err != nil {
		return contract.Changed{}, err
	}
	changed, ran := p.run(ctx, machine, acts)
	if err := p.settle(ctx, machine, removing, true, finished(acts, changed)); err != nil && ran == nil {
		ran = err
	}
	return changed, ran
}

// invariant: the steps that take back the plugins named that a record of the machine holds, each bounded by its
// record and read against the manager's simulation first, and the records they settle; a plugin no record holds is
// left out, since nothing says Spwn installed it.
func (p Plugins) removals(ctx context.Context, machine extension.Machine, records []contract.Install, names []string) ([]act, []contract.Install, error) {
	var acts []act
	var removing []contract.Install
	for _, name := range names {
		at := slices.IndexFunc(records, func(r contract.Install) bool { return r.Plugin == name })
		if at < 0 {
			continue
		}
		record := records[at]
		held, err := p.held(ctx, machine, record.Way)
		if err != nil {
			return nil, nil, err
		}
		var others []domain.Record
		for _, other := range records {
			if !slices.ContainsFunc(removing, func(r contract.Install) bool { return r.Plugin == other.Plugin }) {
				others = append(others, domain.Record{Plugin: other.Plugin, Names: other.Names, Added: other.Added})
			}
		}
		var taken []string
		for _, one := range domain.Removal(domain.Record{Plugin: record.Plugin, Names: record.Names, Added: record.Added}, others) {
			if held(one) {
				taken = append(taken, one)
			}
		}
		if simulation := domain.Simulation(record.Way, taken); simulation != nil {
			ran, err := machine.Run(ctx, simulation...)
			if err != nil || ran.Exit != 0 {
				return nil, nil, contract.StepFailed.Of(fmt.Sprintf("%s: %s (exit %d)", name, strings.Join(simulation, " "), ran.Exit))
			}
			if wider := domain.Widened(ran.Output, taken); len(wider) > 0 {
				return nil, nil, contract.Widens.Of(name + ": " + strings.Join(wider, ", "))
			}
		}
		root := false
		if manifest, found, err := p.Library.Plugin(ctx, name); err == nil && found && manifest.App != nil {
			root = domain.RemovesAsRoot(*manifest.App, record.Way, record.Names)
		}
		for _, s := range domain.Removes(name, record.Way, taken, root) {
			acts = append(acts, act{plugin: name, step: s})
		}
		removing = append(removing, record)
	}
	return acts, removing, nil
}

// invariant: a move installs the plugin by the method of the manager named before its old copy is removed, and the
// record follows the new copy.
func (p Plugins) Move(ctx context.Context, machine extension.Machine, in contract.MoveInput) (contract.Changed, error) {
	records, err := p.records(ctx, machine)
	if err != nil {
		return contract.Changed{}, err
	}
	at := slices.IndexFunc(records, func(r contract.Install) bool { return r.Plugin == in.Plugin })
	if at < 0 {
		return contract.Changed{}, contract.NotInstalled.Of(in.Plugin)
	}
	manifest, found, err := p.Library.Plugin(ctx, in.Plugin)
	switch {
	case err != nil:
		return contract.Changed{}, err
	case !found:
		return contract.Changed{}, contract.Unknown.Of(in.Plugin)
	case manifest.App == nil:
		return contract.Changed{}, contract.NoWay.Of(in.Plugin + " by " + in.To)
	}
	sys, err := p.system(ctx, machine)
	if err != nil {
		return contract.Changed{}, err
	}
	var to *plugin.Method
	for _, method := range manifest.App.Methods {
		if domain.Manager(domain.Way(method)) != in.To || len(domain.Names(method)) == 0 {
			continue
		}
		if _, err := domain.Choose(in.Plugin, plugin.App{Methods: []plugin.Method{method}}, sys); err == nil {
			to = &method
			break
		}
	}
	if to == nil {
		return contract.Changed{}, contract.NoWay.Of(in.Plugin + " by " + in.To)
	}
	removed, err := p.Remove(confirmation.Given(ctx), machine, contract.PluginsInput{Plugins: in.Plugin})
	if err != nil {
		return removed, err
	}
	way := domain.Way(*to)
	held, err := p.held(ctx, machine, way)
	if err != nil {
		return removed, err
	}
	begun := domain.Begin(in.Plugin, domain.Names(*to), held)
	record := contract.Install{Machine: machine.Name(), Plugin: in.Plugin, Way: way, Names: begun.Names, Added: begun.Added, Source: domain.Source(*manifest.App)}
	if err := p.Records.Put(ctx, record); err != nil {
		return removed, contract.RecordUnwritten.Because(in.Plugin, err)
	}
	var acts []act
	for _, s := range domain.Installs(in.Plugin, *manifest.App, *to, "") {
		acts = append(acts, act{plugin: in.Plugin, step: s})
	}
	changed, ran := p.run(ctx, machine, acts)
	if err := p.settle(ctx, machine, []contract.Install{record}, false, finished(acts, changed)); err != nil && ran == nil {
		ran = err
	}
	changed.Steps = append(removed.Steps, changed.Steps...)
	return changed, ran
}

// invariant: a plan that holds a step whose writes cannot be said runs only once the owner gave the word for it.
func asked(ctx context.Context, acts []act) error {
	for _, a := range acts {
		if why, unknown := a.step.Unknown(); unknown && !confirmation.IsGiven(ctx) {
			return contract.UnknownWrites.Of(a.plugin + ": " + a.step.Does() + ": " + why)
		}
	}
	return nil
}

func (p Plugins) records(ctx context.Context, machine extension.Machine) ([]contract.Install, error) {
	records, damaged, err := p.Records.Of(ctx, machine.Name())
	switch {
	case err != nil:
		return nil, contract.RecordUnreadable.Because(machine.Name(), err)
	case len(damaged) > 0:
		return nil, contract.RecordUnreadable.Of(strings.Join(damaged, ", "))
	}
	return records, nil
}

// invariant: the plugins asked, and every one they require, read from the Library in the order they install in; a
// plugin's app with no method for the machine's system refuses the whole plan.
func (p Plugins) read(ctx context.Context, machine extension.Machine, wanted []string, requiring bool) ([]chosen, error) {
	sys, err := p.system(ctx, machine)
	if err != nil {
		return nil, err
	}
	read := map[string]chosen{}
	var failed error
	var all map[string]plugin.Manifest
	requires := func(name string) ([]string, bool) {
		manifest, found, err := p.Library.Plugin(ctx, name)
		if err != nil || !found {
			failed = errors.Join(failed, err)
			return nil, false
		}
		one := chosen{name: name, manifest: manifest}
		needs := slices.Clone(manifest.Requires)
		if manifest.App != nil {
			method, err := domain.Choose(name, *manifest.App, sys)
			if err != nil {
				failed = errors.Join(failed, err)
				return nil, true
			}
			one.method, one.app = method, true
			if way := domain.Way(method); way != "script" && way != "path" && !slices.Contains(sys.Ways, way) {
				if all == nil {
					all, err = p.all(ctx)
					failed = errors.Join(failed, err)
				}
				needs = append(needs, domain.Brings(method, sys, all)...)
			}
		}
		read[name] = one
		if !requiring {
			return nil, true
		}
		return needs, true
	}
	order, err := domain.Order(wanted, requires)
	if failed != nil {
		return nil, failed
	}
	if err != nil {
		return nil, err
	}
	chosen := make([]chosen, len(order))
	for i, name := range order {
		chosen[i] = read[name]
	}
	return chosen, nil
}

func (p Plugins) all(ctx context.Context) (map[string]plugin.Manifest, error) {
	names, err := p.Library.Plugins(ctx)
	if err != nil {
		return nil, err
	}
	all := map[string]plugin.Manifest{}
	for _, name := range names {
		manifest, found, err := p.Library.Plugin(ctx, name)
		if err != nil {
			return nil, err
		}
		if found {
			all[name] = manifest
		}
	}
	return all, nil
}

// invariant: a machine is a Mac when its kernel says Darwin, and Homebrew's casks are its way when brew answers; any
// other is a Linux of the Debian family, the system every guest Spwn makes runs, whose way is apt.
func (p Plugins) system(ctx context.Context, machine extension.Machine) (domain.System, error) {
	ran, err := machine.Run(ctx, "uname", "-s")
	if err != nil {
		return domain.System{}, err
	}
	if strings.TrimSpace(ran.Output) != "Darwin" {
		return domain.System{OS: "linux", Families: []string{"debian", "linux"}, Ways: []string{"apt"}}, nil
	}
	sys := domain.System{OS: "macos"}
	if listed, err := machine.Run(ctx, "brew", "list", "--cask"); err == nil && listed.Exit == 0 {
		sys.Ways = append(sys.Ways, "cask")
	}
	return sys, nil
}

// value: whether the machine holds a name of a way, as its manager reads it now.
func (p Plugins) held(ctx context.Context, machine extension.Machine, way string) (func(string) bool, error) {
	switch way {
	case "apt":
		return func(name string) bool {
			ran, err := machine.Run(ctx, "dpkg-query", "--show", "--showformat=${Version}\\n", name)
			return err == nil && ran.Exit == 0
		}, nil
	case "cask":
		listed, err := machine.Run(ctx, "brew", "list", "--cask")
		if err != nil {
			return nil, err
		}
		casks := strings.Fields(listed.Output)
		return func(name string) bool { return slices.Contains(casks, name) }, nil
	}
	return func(string) bool { return false }, nil
}

// invariant: after the manager ran, however it ended, each record is read against the machine again and written whole
// with what it holds now. An install whose names the machine holds none of is forgotten, and so is a removal that
// left none of what its install added. A script's install is kept once its script ran to its end, and forgotten
// otherwise, so the next install runs it again.
func (p Plugins) settle(ctx context.Context, machine extension.Machine, records []contract.Install, removal bool, finished func(plugin string) bool) error {
	for _, record := range records {
		if record.Way == "script" && !removal {
			if !finished(record.Plugin) {
				if err := p.Records.Forget(ctx, machine.Name(), record.Plugin); err != nil {
					return contract.RecordUnwritten.Because(record.Plugin, err)
				}
			}
			continue
		}
		held, err := p.held(ctx, machine, record.Way)
		if err != nil {
			return contract.RecordUnwritten.Because(record.Plugin, err)
		}
		kept := domain.Kept(domain.Record{Plugin: record.Plugin, Names: record.Names, Added: record.Added}, held)
		if !removal && !slices.ContainsFunc(record.Names, held) || removal && len(kept.Added) == 0 {
			if err := p.Records.Forget(ctx, machine.Name(), record.Plugin); err != nil {
				return contract.RecordUnwritten.Because(record.Plugin, err)
			}
			continue
		}
		record.Added = kept.Added
		if err := p.Records.Put(ctx, record); err != nil {
			return contract.RecordUnwritten.Because(record.Plugin, err)
		}
	}
	return nil
}

// value: whether every step of a plugin ran to its end in a plan.
func finished(acts []act, changed contract.Changed) func(plugin string) bool {
	return func(plugin string) bool {
		planned := 0
		for _, a := range acts {
			if a.plugin == plugin {
				planned++
			}
		}
		done := 0
		for _, step := range changed.Steps {
			if step.Plugin == plugin {
				done++
			}
		}
		return done == planned
	}
}

// invariant: a script's body is fetched once per act, as the user, into the engine, which hashes those bytes and hands
// the very same bytes to the step that runs them: nothing between the hash and the run is read again, from the address
// or from a file. No file is written, since a machine's run takes words and no input; so a body past the most a
// machine takes in one word refuses the plan here, before anything of it runs.
func (p Plugins) fetch(ctx context.Context, machine extension.Machine, plugin, address string) (body, digest string, err error) {
	got, err := machine.Run(ctx, "curl", "-fsSL", "--proto", "=https", address)
	switch {
	case err != nil:
		return "", "", contract.StepFailed.Because(plugin+": curl "+address, err)
	case got.Exit != 0:
		return "", "", contract.StepFailed.Of(fmt.Sprintf("%s: curl %s (exit %d)", plugin, address, got.Exit))
	case len(got.Output) > domain.MostBody:
		return "", "", contract.ScriptTooLarge.Of(fmt.Sprintf("%s: %s serves %d bytes, past the %d (128 KiB) a machine takes in one word", plugin, address, len(got.Output), domain.MostBody))
	}
	sum := sha256.Sum256([]byte(got.Output))
	return got.Output, "sha256:" + hex.EncodeToString(sum[:]), nil
}

// invariant: a plan with admin steps names them all and asks the port of root once, before its first step: refused,
// no step runs. Its steps run in order, the first that does not succeed stops the rest, and the rights are given back
// when it ends, however it ends. On a Mac every script that is no admin step runs confined by the sandbox of macOS, so a
// program it starts by itself, at any depth, never reaches root nor draws a password dialog; with no confinement
// handed, a plan with such a step is refused there before anything runs. A step of a manager, brew or apt, runs the
// program its words name and is not confined: Homebrew starts a sandbox of its own, which macOS refuses inside another.
func (p Plugins) run(ctx context.Context, machine extension.Machine, acts []act) (changed contract.Changed, err error) {
	changed = contract.Changed{Machine: machine.Name(), Steps: []contract.Done{}}
	if err := p.asUser(acts); err != nil {
		return changed, err
	}
	mac, err := p.mac(ctx, machine, acts)
	if err != nil {
		return changed, err
	}
	var admin []system.Admin
	for _, a := range acts {
		if a.step.Root() {
			admin = append(admin, system.Admin{Does: a.plugin + ": " + a.step.Does(), Command: command(a.step)})
		}
	}
	var authorized system.Authorized
	if len(admin) > 0 {
		if p.Root == nil {
			return changed, contract.RootRefused.Of(machine.Name())
		}
		root, err := p.Root(ctx, machine)
		if err != nil {
			return changed, contract.RootRefused.Because(machine.Name(), err)
		}
		authorized, err = root.Authorize(ctx, admin)
		if err != nil {
			return changed, contract.RootRefused.Because(machine.Name(), err)
		}
		defer func() {
			if ended := authorized.End(ctx); ended != nil && err == nil {
				err = contract.RootKept.Because(machine.Name(), ended)
			}
		}()
	}
	return p.carry(ctx, machine, acts, mac, func(ctx context.Context, admin step.Step) (extension.Ran, error) {
		done, err := authorized.Run(ctx, command(admin))
		return extension.Ran{Output: done.Output, Exit: done.Exit}, err
	})
}

// invariant: the steps run in order, an admin step through root alone and on a Mac a script confined, and the first
// that does not succeed stops the rest; what ran is answered with the failure.
func (p Plugins) carry(ctx context.Context, machine extension.Machine, acts []act, mac bool, root extension.AsRoot) (contract.Changed, error) {
	changed := contract.Changed{Machine: machine.Name(), Steps: []contract.Done{}}
	for _, a := range acts {
		var ran extension.Ran
		var failed error
		if a.step.Root() {
			ran, failed = root(ctx, a.step)
		} else if mac && confined(a) {
			ran, failed = machine.Run(ctx, p.Confine(a.step.Run())...)
		} else {
			ran, failed = machine.Run(ctx, a.step.Run()...)
		}
		switch {
		case failed != nil:
			return changed, contract.StepFailed.Because(a.plugin+": "+a.step.Does(), failed)
		case ran.Exit != 0:
			return changed, contract.StepFailed.Of(fmt.Sprintf("%s: %s (exit %d)", a.plugin, a.step.Does(), ran.Exit))
		}
		why, _ := a.step.Unknown()
		changed.Steps = append(changed.Steps, contract.Done{Plugin: a.plugin, Does: a.step.Does(), Root: a.step.Root(), Writes: append([]string{}, a.step.Files()...), Unknown: why})
	}
	return changed, nil
}

// invariant: a step that is no admin step runs as the user, judged by the guard of `core/engine/system` that judges
// the engine's own steps. One whose program, or any name in the words it runs, is a program that reaches root by
// itself refuses the whole plan before anything runs; with no guard handed, every such step does.
func (p Plugins) asUser(acts []act) error {
	for _, a := range acts {
		if a.step.Root() {
			continue
		}
		if p.Escalates == nil {
			return contract.Escalates.Of(a.plugin + ": " + a.step.Does())
		}
		words := a.step.Run()
		if a.fetched {
			words = words[:len(words)-1]
		}
		for _, word := range words {
			if slices.ContainsFunc(strings.FieldsFunc(word, apart), p.Escalates) {
				return contract.Escalates.Of(a.plugin + ": " + a.step.Does())
			}
		}
	}
	return nil
}

// value: whether a step runs confined on a Mac: a script, free shell whose writes are not declared, that is no admin
// step.
func confined(a act) bool {
	_, script := a.step.Unknown()
	return script && !a.step.Root()
}

// value: whether the plan's scripts run on a Mac, read once and only when the plan has one; on a Mac with no
// confinement handed, the plan is refused.
func (p Plugins) mac(ctx context.Context, machine extension.Machine, acts []act) (bool, error) {
	at := slices.IndexFunc(acts, confined)
	if at < 0 {
		return false, nil
	}
	ran, err := machine.Run(ctx, "uname", "-s")
	if err != nil {
		return false, err
	}
	if strings.TrimSpace(ran.Output) != "Darwin" {
		return false, nil
	}
	if p.Confine == nil {
		return false, contract.Escalates.Of(acts[at].plugin + ": " + acts[at].step.Does())
	}
	return true, nil
}

// value: what parts the names in the words of a shell, so `curl x | /usr/bin/sudo sh` names /usr/bin/sudo.
func apart(r rune) bool {
	return !unicode.IsLetter(r) && !unicode.IsDigit(r) && !strings.ContainsRune("._/+-", r)
}

func command(s step.Step) system.Command {
	run := s.Run()
	return system.Command{Program: run[0], Args: run[1:]}
}
