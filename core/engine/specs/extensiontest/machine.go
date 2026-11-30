package extensiontest

import (
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/engine/system"
	systemfiles "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/specs/systems"
)

// value: a machine held in memory, for the specs of an extension: it answers the commands it was told and shelves
// the entries the extension ships. Ran is every command asked of it, in order.
type Machine struct {
	name    string
	of      extension.Extension
	answers map[string]extension.Ran
	on      *systems.System
	system  *systems.Machine
	Ran     []string

	unplugged  bool
	engine     int
	fails      error
	port       systemfiles.RootPort
	configured map[string]string
	remembered map[string][]json.RawMessage
	home       string
	installed  []string
	turned     *bool
	declared   *bool
	follows    string
	stopped    bool
	starting   error
	wanted     map[string]json.RawMessage
}

// value: the machine is stopped: it runs nothing until it is started, and a start makes it run again.
func (m *Machine) Stop() *Machine {
	m.stopped = true
	return m
}

// value: a start of the machine fails with why, and leaves it stopped.
func (m *Machine) StartFails(why error) *Machine {
	m.starting = why
	return m
}

// invariant: a stopped machine starts and answers true, written on its line as `start`; one that runs answers false
// and nothing is written; a start told to fail is an error, written all the same. A start reaches the machine as the
// core hands it, scoped by the grants the extension declares.
func (m *Machine) Start(ctx context.Context) (bool, error) {
	return host.Scoped(m.of, starter{machine: m}).Start(ctx)
}

type starter struct {
	extension.Machine
	machine *Machine
}

func (s starter) Start(context.Context) (bool, error) {
	m := s.machine
	if !m.stopped {
		return false, nil
	}
	m.Ran = append(m.Ran, "start")
	if m.starting != nil {
		return false, m.starting
	}
	m.stopped = false
	return true, nil
}

// value: the file the machine follows writes the document under a key of the extension.
func (m *Machine) Wants(file, key string, document string) *Machine {
	if m.wanted == nil {
		m.wanted = map[string]json.RawMessage{}
	}
	m.follows, m.wanted[key] = file, json.RawMessage(document)
	return m
}

func (m *Machine) Wanted(ctx context.Context, key string) (string, json.RawMessage, error) {
	return host.Scoped(m.of, wanter{machine: m}).Wanted(ctx, key)
}

type wanter struct {
	extension.Machine
	machine *Machine
}

func (w wanter) Wanted(_ context.Context, key string) (string, json.RawMessage, error) {
	wanted, said := w.machine.wanted[key]
	if !said {
		return "", nil, nil
	}
	return w.machine.follows, wanted, nil
}

func NewMachine(name string, of extension.Extension) *Machine {
	return &Machine{name: name, of: of, answers: map[string]extension.Ran{}, configured: map[string]string{}, remembered: map[string][]json.RawMessage{}}
}

// invariant: a command the machine was not told answers exit 127, as a shell does for a program it does not have.
func (m *Machine) Answer(output string, exit int, command ...string) *Machine {
	m.answers[strings.Join(command, " ")] = extension.Ran{Output: output, Exit: exit}
	return m
}

// invariant: a machine on a fake system answers every command by the model of its program, from the state the runs
// before it left, and writes what it printed on its two streams, in that order; a run no case has said is an error
// that names it, never an answer. What a proof lays is the state, never what a program prints.
func (m *Machine) On(system systems.System) *Machine {
	m.on, m.system = &system, nil
	return m
}

// invariant: a machine on a fake system boots at its first run after `On` or `Homed`, so a home the proof gives it,
// before or after, is the home of the booted system: its user's home is that folder, and its ground is the files laid there by then, each by
// its path below it. A model's answers and the home the extension is handed name the same folder.
func (m *Machine) booted() (*systems.Machine, error) {
	if m.system != nil || m.on == nil {
		return m.system, nil
	}
	system := *m.on
	if m.home == "" {
		m.system = system.Boot(nil)
		return m.system, nil
	}
	ground := map[string]string{}
	err := filepath.WalkDir(m.home, func(at string, entry fs.DirEntry, err error) error {
		if err != nil || !entry.Type().IsRegular() {
			return err
		}
		data, err := os.ReadFile(at)
		below, _ := filepath.Rel(m.home, at)
		ground[filepath.ToSlash(below)] = string(data)
		return err
	})
	if err != nil {
		return nil, err
	}
	system.Ground.Home, system.Ground.Workdir = m.home, m.home
	m.system = system.Boot(ground)
	return m.system, nil
}

// invariant: an unplugged machine runs nothing: every command is an error, never an answer.
func (m *Machine) Unplug() *Machine {
	m.unplugged = true
	return m
}

// value: the machine the engine runs on, as that process; a machine of the kit is one it does not run on until told.
func (m *Machine) Hosting(engine int) *Machine {
	m.engine = engine
	return m
}

func (m *Machine) Engine() int { return m.engine }

// value: the home of the machine, a real folder of the proof held by the door of This Mac, so a link and a file of
// two names are what they are on a disk, and on a fake system the home of its user; and the programs installed at
// those paths. A machine of the kit has none until told, and is then one the engine holds no door to.
func (m *Machine) Homed(root string, installed ...string) *Machine {
	m.home, m.installed, m.system = root, installed, nil
	return m
}

// value: a home that reads as Homed does and fails every change with why, as a disk gone midway does.
func (m *Machine) HomedFailing(root string, why error) *Machine {
	m.home, m.fails, m.system = root, why, nil
	return m
}

func (m *Machine) Home(context.Context) (extension.Home, error) {
	if m.home == "" {
		return nil, host.Homeless.Of(m.name)
	}
	return m.held()
}

// invariant: the home of the machine is held as the engine holds This Mac's, so its folders and its plain files go
// through one owner.
func (m *Machine) held() (host.Held, error) {
	files, err := system.Folder(m.home)
	if err != nil {
		return nil, err
	}
	if m.fails != nil {
		files = failing{Files: files, why: m.fails}
	}
	return host.Home(m.home, files), nil
}

type failing struct {
	systemfiles.Files
	why error
}

func (f failing) Make(context.Context, string) error         { return f.why }
func (f failing) Erase(context.Context, string) error        { return f.why }
func (f failing) Move(context.Context, string, string) error { return f.why }

// value: the machine's one port of root gives its rights, and writes on its line each step it is asked (`asked: `),
// each command it runs as root (`root: `) and its end (`ended`); a command answers the exit it is told. With none told,
// the port is the one a host has while no face draws its question, which refuses every plan. As a host's port, it
// holds one plan at a time: a plan asked while another holds is refused, where a host's would wait for it forever.
func (m *Machine) Admitting(exit int) *Machine {
	m.port = &admitting{machine: m, exit: exit}
	return m
}

type admitting struct {
	machine *Machine
	exit    int
	holding bool
}

func (p *admitting) Authorize(_ context.Context, steps []systemfiles.Admin) (systemfiles.Authorized, error) {
	if p.holding {
		return nil, errors.New("a plan asked while another holds root: a host's port waits for it to end")
	}
	p.holding = true
	for _, step := range steps {
		p.machine.Ran = append(p.machine.Ran, "asked: "+strings.Join(append([]string{step.Command.Program}, step.Command.Args...), " "))
	}
	return p, nil
}

func (p *admitting) Run(_ context.Context, command systemfiles.Command) (systemfiles.Ran, error) {
	p.machine.Ran = append(p.machine.Ran, "root: "+strings.Join(append([]string{command.Program}, command.Args...), " "))
	return systemfiles.Ran{Exit: p.exit}, nil
}

func (p *admitting) End(context.Context) error {
	p.holding = false
	p.machine.Ran = append(p.machine.Ran, "ended")
	return nil
}

// invariant: a plan reaches the port of the machine as the core hands it, scoped by what the extension declares:
// an extension that asks for a plan it does not declare is refused here as it is in the program.
func (m *Machine) Root(ctx context.Context, plan string) (extension.Rooted, error) {
	port := m.port
	if port == nil {
		port = system.Host("")
	}
	return host.Scoped(m.of, rootOnly{port: port, of: m.of}).Root(ctx, plan)
}

// value: a handle that reaches root alone, so the scope the core puts on it is the one that checks the plan.
type rootOnly struct {
	extension.Machine
	port systemfiles.RootPort
	of   extension.Extension
}

func (r rootOnly) Root(ctx context.Context, name string) (extension.Rooted, error) {
	plan, _ := host.Plan(r.of, name)
	return host.Root(ctx, r.port, plan)
}

// invariant: a file of the home is reached as the core hands it, scoped by what the extension declares, through the
// real door of files.
func (m *Machine) Read(ctx context.Context, folder, name string) ([]byte, error) {
	m.Ran = append(m.Ran, "read: "+folder+"/"+name)
	return host.Scoped(m.of, m.door()).Read(ctx, folder, name)
}

func (m *Machine) Remove(ctx context.Context, folder, name string) error {
	m.Ran = append(m.Ran, "remove: "+folder+"/"+name)
	return host.Scoped(m.of, m.door()).Remove(ctx, folder, name)
}

func (m *Machine) Installed(ctx context.Context, path string) (bool, error) {
	return host.Scoped(m.of, m.door()).Installed(ctx, path)
}

// value: a handle that reaches the files of the home alone, as the engine's handle of the Mac it runs on does.
type homeOnly struct {
	extension.Machine
	machine   *Machine
	installed []string
}

func (m *Machine) door() homeOnly {
	return homeOnly{machine: m, installed: m.installed}
}

func (h homeOnly) files() (host.Held, error) {
	if h.machine.home == "" {
		return nil, systemfiles.NoDoor.Of(h.machine.name)
	}
	return h.machine.held()
}

func (h homeOnly) Read(ctx context.Context, folder, name string) ([]byte, error) {
	home, err := h.files()
	if err != nil {
		return nil, err
	}
	return home.File(ctx, folder+"/"+name)
}

func (h homeOnly) Remove(ctx context.Context, folder, name string) error {
	home, err := h.files()
	if err != nil {
		return err
	}
	return home.Remove(ctx, folder+"/"+name)
}

func (h homeOnly) Installed(_ context.Context, path string) (bool, error) {
	if h.machine.home == "" {
		return false, systemfiles.NoDoor.Of(h.machine.name)
	}
	return slices.Contains(h.installed, path), nil
}

// invariant: the extension is on for a machine of the kit by its default, on unless marked `Opt`, until it turns its
// own switch; a file the machine follows that names it wins, and no switch is written. How the order is read is the
// engine's, proved by its own specs.
func (m *Machine) TurnedOn(context.Context) (bool, error) {
	switch {
	case m.declared != nil:
		return *m.declared, nil
	case m.turned != nil:
		return *m.turned, nil
	}
	return !m.of.Opt, nil
}

func (m *Machine) Turn(_ context.Context, on bool) (string, error) {
	if m.declared != nil {
		return m.follows, nil
	}
	m.turned = &on
	return "", nil
}

// value: the machine follows a file that names the extension under `extensions:`, on or off.
func (m *Machine) Follows(file string, on bool) *Machine {
	m.follows, m.declared = file, &on
	return m
}

// value: a key of the extension's configuration, set as the environment would set it; every other key is its default.
func (m *Machine) Configure(key, value string) *Machine {
	m.configured[key] = value
	return m
}

func (m *Machine) Configuration() extension.Values {
	section := host.Section(m.of)
	resolved, err := configuration.Resolve([]configuration.Section{section}, configuration.Source{Variable: func(name string) (string, bool) {
		for key, value := range m.configured {
			if section.Variable(key) == name {
				return value, true
			}
		}
		return "", false
	}})
	if err != nil {
		panic(err)
	}
	return resolved[section.Name]
}

func (m *Machine) Name() string { return m.name }

func (m *Machine) Run(_ context.Context, command ...string) (extension.Ran, error) {
	if m.unplugged || m.stopped {
		return extension.Ran{}, errors.New("the machine does not answer")
	}
	line := strings.Join(command, " ")
	m.Ran = append(m.Ran, line)
	system, err := m.booted()
	if err != nil {
		return extension.Ran{}, err
	}
	if system != nil {
		answer, err := system.Run(command, "")
		if err != nil {
			return extension.Ran{}, err
		}
		return extension.Ran{Output: answer.Stdout + answer.Stderr, Exit: answer.Exit}, nil
	}
	if ran, told := m.answers[line]; told {
		return ran, nil
	}
	return extension.Ran{Exit: 127}, nil
}

func (m *Machine) Entries(ctx context.Context, kind string) ([]extension.Entry, error) {
	for _, declared := range m.of.Kinds {
		if declared.Name == kind {
			return host.Entries(ctx, declared, nil)
		}
	}
	return nil, nil
}

// invariant: a history is held in memory, and bounded as the extension declared it, the way the core bounds it.
func (m *Machine) Remember(_ context.Context, history string, document json.RawMessage) error {
	keeps, err := host.Keeps(m.of, history)
	if err != nil {
		return err
	}
	kept := append(m.remembered[history], document)
	m.remembered[history] = kept[max(0, len(kept)-keeps):]
	return nil
}

func (m *Machine) History(_ context.Context, history string) ([]json.RawMessage, error) {
	if _, err := host.Keeps(m.of, history); err != nil {
		return nil, err
	}
	return slices.Clone(m.remembered[history]), nil
}

// value: one command of the program an extension would be linked in, run on this machine, as a face is handed it:
// its exit status, each document it answered as JSON, one a line, and its failure by code, subject and cause.
func (m *Machine) Command(args ...string) (exit int, answered, refused string) {
	open := func(_ context.Context, name string) (extension.Machine, error) {
		if name != m.name {
			return nil, host.NoMachine.Of(name)
		}
		return m, nil
	}
	names := func(context.Context) ([]string, error) { return []string{m.name}, nil }
	told, answered, refused := command.Program{Name: "spwn", Calls: host.Calls(m.of, open, names)}.Told(context.Background(), args)
	return int(told), answered, refused
}
