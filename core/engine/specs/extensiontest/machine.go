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
	door "spwn.sh/core/engine/system"
	system "spwn.sh/core/engine/system/contract"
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
	home       string
	fails      error
	configured map[string]string
	remembered map[string][]json.RawMessage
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
// two names are what they are on a disk, and on a fake system the home of its user; a machine of the kit has none
// until told.
func (m *Machine) Homed(root string) *Machine {
	m.home, m.system = root, nil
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
	files, err := door.Folder(m.home)
	if err != nil {
		return nil, err
	}
	if m.fails != nil {
		files = failing{Files: files, why: m.fails}
	}
	return host.Home(m.home, files), nil
}

type failing struct {
	system.Files
	why error
}

func (f failing) Make(context.Context, string) error         { return f.why }
func (f failing) Erase(context.Context, string) error        { return f.why }
func (f failing) Move(context.Context, string, string) error { return f.why }

// invariant: the extension is on for a machine of the kit: what turns it off is the engine's, proved by its own specs.
func (m *Machine) TurnedOn(context.Context) (bool, error) { return true, nil }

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
	if m.unplugged {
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
	told, answered, refused := command.Program{Name: "spwn", Calls: host.Calls(m.of, open)}.Told(context.Background(), args)
	return int(told), answered, refused
}
