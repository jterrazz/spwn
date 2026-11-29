package extensiontest

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
)

// value: a machine held in memory, for the specs of an extension: it answers the commands it was told and shelves
// the entries the extension ships. Ran is every command asked of it, in order.
type Machine struct {
	name    string
	of      extension.Extension
	answers map[string]extension.Ran
	Ran     []string

	unplugged  bool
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

// invariant: an unplugged machine runs nothing: every command is an error, never an answer.
func (m *Machine) Unplug() *Machine {
	m.unplugged = true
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
	if m.unplugged {
		return extension.Ran{}, errors.New("the machine does not answer")
	}
	line := strings.Join(command, " ")
	m.Ran = append(m.Ran, line)
	if ran, told := m.answers[line]; told {
		return ran, nil
	}
	return extension.Ran{Exit: 127}, nil
}

func (m *Machine) Entries(_ context.Context, kind string) ([]extension.Entry, error) {
	for _, declared := range m.of.Kinds {
		if declared.Name == kind {
			return host.Entries(declared, nil)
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

// value: one command of the program an extension would be linked in, run on this machine: its exit status and its
// two streams, exactly as a person reads them.
func (m *Machine) Command(args ...string) (exit int, stdout, stderr string) {
	var out, err bytes.Buffer
	open := func(_ context.Context, name string) (extension.Machine, error) {
		if name != m.name {
			return nil, host.NoMachine.Of(name)
		}
		return m, nil
	}
	program := command.Program{Name: "spwn", Calls: host.Calls(m.of, open), Out: &out, Err: &err}
	exit = int(program.Run(context.Background(), args))
	return exit, out.String(), err.String()
}
