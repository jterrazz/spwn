package application

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/record"
)

// value: the store of the switches, one row per machine and extension turned by its owner; a machine and an
// extension with no row is on. Only the owner can turn one again, so a reset never reaches it.
var Store = record.Declare("extensions.switches", record.Kept, contract.SwitchDocument)

// value: what the file a machine follows declares under one key, as the space that owns the file reads it: the file's
// name and the document under the key, absent when the file says nothing there; follows is false for a machine that
// follows no file.
type Declared func(ctx context.Context, machine, key string) (file string, wanted json.RawMessage, follows bool, err error)

type Switches struct {
	// invariant: the extensions are the ones the program listed; none is known here by name.
	Names []string
	// value: the extensions off for a machine until its owner turns them on there, each marked `Opt`.
	Opted    []string
	Fleet    gateway.Fleet
	Book     record.Book[contract.Switch]
	Declared Declared
}

func OpenSwitches(shelf record.Shelf) record.Book[contract.Switch] {
	return record.Open(Store, contract.SwitchDocument, shelf)
}

func kept(machine, name string) string { return machine + "/" + name }

// invariant: a machine renamed takes every switch its owner turned for it, each under the new name, its document as it
// is, so a machine that takes the old name later starts from the defaults.
func CarriedSwitches(from, to string) record.Move {
	return record.Move{Store: Store.Name, Row: func(key string, document []byte) (string, []byte, bool, error) {
		name, found := strings.CutPrefix(key, from+"/")
		return kept(to, name), document, found, nil
	}}
}

func (s Switches) declared(ctx context.Context, machine string) (string, map[string]bool, bool, error) {
	if s.Declared == nil {
		return "", nil, false, nil
	}
	file, wanted, follows, err := s.Declared(ctx, machine, contract.SwitchesKey)
	if err != nil || !follows {
		return file, nil, follows, err
	}
	read, err := s.read(wanted)
	return file, read, true, err
}

// invariant: what the key `extensions` holds is a document of names, each one of this build, each `on` or `off`;
// anything else is refused whole, by the first name that is wrong.
func (s Switches) read(wanted json.RawMessage) (map[string]bool, error) {
	if len(wanted) == 0 || string(wanted) == "null" {
		return map[string]bool{}, nil
	}
	var said map[string]string
	if err := json.Unmarshal(wanted, &said); err != nil {
		return nil, contract.BadSwitches.Because("extensions", err)
	}
	read := make(map[string]bool, len(said))
	for _, name := range slices.Sorted(maps.Keys(said)) {
		switch {
		case !slices.Contains(s.Names, name):
			return nil, contract.BadSwitches.Of(name + ": no extension of this build")
		case said[name] != "on" && said[name] != "off":
			return nil, contract.BadSwitches.Of(name + ": " + said[name])
		}
		read[name] = said[name] == "on"
	}
	return read, nil
}

// invariant: what is on for a machine is read in one order: the line the file the machine follows writes for the
// extension, which Spwn reads and never writes; then the switch its owner turned in the memory; then the default:
// on, or off for an extension marked `Opt`.
func (s Switches) TurnedOn(ctx context.Context, machine, name string) (bool, error) {
	_, declared, _, err := s.declared(ctx, machine)
	if err != nil {
		return false, err
	}
	if on, named := declared[name]; named {
		return on, nil
	}
	switched, found, err := s.Book.Get(ctx, kept(machine, name))
	if err != nil || !found {
		return !slices.Contains(s.Opted, name), err
	}
	return switched.On, nil
}

// invariant: the extension turns its own switch for the machine it is handed, as its owner would by `extensions on`
// or `off`, and through the same one write; a file the machine follows that names it is answered by its name, and
// nothing is written.
func (s Switches) Own(ctx context.Context, machine, name string, on bool) (string, error) {
	file, _, err := s.write(ctx, machine, name, on)
	return file, err
}

// invariant: a switch writes one row of the memory and nothing else: what the extension holds on the machine, its
// histories and its files, is never reached. A switch of an extension the file the machine follows names is refused
// with the line to write there, since the file wins, and nothing is written; any other is written as for a machine
// that follows no file.
func (s Switches) Turn(on bool) func(ctx context.Context, in contract.Turned) (contract.Switched, error) {
	return func(ctx context.Context, in contract.Turned) (contract.Switched, error) {
		if !slices.Contains(s.Names, in.Extension) {
			return contract.Switched{}, contract.NoExtension.Of(in.Extension)
		}
		if in.Machine == "" {
			return contract.Switched{}, contract.Unnamed.Of("")
		}
		if err := s.Fleet.Find(ctx, in.Machine); err != nil {
			return contract.Switched{}, err
		}
		file, written, err := s.write(ctx, in.Machine, in.Extension, on)
		if err != nil {
			return contract.Switched{}, err
		}
		if !written {
			return contract.Switched{}, contract.Declared.Of(file + ": " + in.Extension + ": " + word(on))
		}
		return contract.Switched{Extension: in.Extension, Machine: in.Machine, On: on}, nil
	}
}

// invariant: the one write of a switch: the file the machine follows, when it names the extension, is answered by its
// name and nothing is written.
func (s Switches) write(ctx context.Context, machine, name string, on bool) (file string, written bool, err error) {
	file, declared, _, err := s.declared(ctx, machine)
	if err != nil {
		return "", false, err
	}
	if _, named := declared[name]; named {
		return file, false, nil
	}
	document, err := json.Marshal(map[string]any{"kind": contract.SwitchDocument.Kind, "on": on})
	if err != nil {
		return "", false, err
	}
	return "", true, s.Book.Put(ctx, kept(machine, name), document)
}

func word(on bool) string {
	if on {
		return "on"
	}
	return "off"
}

// invariant: the key `extensions` is planned like every key of a file, and its plan runs nothing on the machine: a
// machine that follows the file is switched by reading it, so what is wrong under the key is refused at the plan.
func (s Switches) Key() extension.Key {
	return extension.Key{Name: contract.SwitchesKey, Plan: func(_ context.Context, _ extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
		_, err := s.read(wanted)
		return nil, err
	}}
}
