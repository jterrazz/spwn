package application

import (
	"context"
	"encoding/json"
	"maps"
	"slices"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/record"
)

// value: the store of the preferences of this Mac, one row per preference its owner gave; a reset never reaches it.
var PreferencesStore = record.Declare("preferences.kept", record.Kept, contract.PreferenceDocument)

func OpenPreferences(shelf record.Shelf) record.Book[contract.Given] {
	return record.Open(PreferencesStore, contract.PreferenceDocument, shelf)
}

// value: a preference the program reads, with what it says and its value when nobody gave one.
type known struct {
	name, summary, value string
}

// value: every preference the program reads, in the order it shows them.
var preferences = []known{
	{name: contract.NamePreference, summary: "the name of this Mac, as other devices see it; spwn init gives it"},
}

// value: the keys of the released program's preferences, each with where what it held is written now.
var retired = map[string]string{
	"vm_user":      "nothing: a machine's user is the one its image makes",
	"user_email":   "the git-identity setting of a Machinefile",
	"user_name":    "the git-identity setting of a Machinefile",
	"macs":         "nothing: pair the other Mac with spwn devices pair",
	"ports":        "the ports key of a Machinefile",
	"off_here":     "the extensions key of a Machinefile, or spwn extensions off",
	"never_sleeps": "nothing: keep this Mac awake with spwn awake",
	"machinefile":  "nothing: follow a Machinefile with spwn machinefile follow",
}

const unknownKey = "nothing: no preference has this name, and spwn preferences show lists them"

type Preferences struct {
	Book     record.Book[contract.Given]
	Declared Declared
}

// invariant: what the key `preferences` holds is a document of names, each with its value as text; a name the
// program does not read stops nothing and is said with what to write instead, a value that is not text refuses the
// whole key.
func (p Preferences) read(wanted json.RawMessage) (map[string]string, []contract.Unread, error) {
	if len(wanted) == 0 || string(wanted) == "null" {
		return map[string]string{}, []contract.Unread{}, nil
	}
	var said map[string]any
	if err := json.Unmarshal(wanted, &said); err != nil {
		return nil, nil, contract.BadPreferences.Because(contract.PreferencesKey, err)
	}
	read, unread := map[string]string{}, []contract.Unread{}
	for _, name := range slices.Sorted(maps.Keys(said)) {
		if !slices.ContainsFunc(preferences, func(k known) bool { return k.name == name }) {
			instead, was := retired[name]
			if !was {
				instead = unknownKey
			}
			unread = append(unread, contract.Unread{Key: name, Instead: instead})
			continue
		}
		value, text := said[name].(string)
		if !text || value == "" {
			return nil, nil, contract.BadPreferences.Of(name)
		}
		read[name] = value
	}
	return read, unread, nil
}

func (p Preferences) declared(ctx context.Context) (string, map[string]string, []contract.Unread, error) {
	if p.Declared == nil {
		return "", map[string]string{}, []contract.Unread{}, nil
	}
	file, wanted, follows, err := p.Declared(ctx, extension.ThisMac, contract.PreferencesKey)
	if err != nil {
		return "", nil, nil, err
	}
	if !follows {
		return "", map[string]string{}, []contract.Unread{}, nil
	}
	read, unread, err := p.read(wanted)
	return file, read, unread, err
}

// invariant: a preference is read in one order: the line the Machinefile this Mac follows writes for it, which Spwn
// reads and never writes; then the value its owner gave, kept in the memory; then its default.
func (p Preferences) Show(ctx context.Context, _ contract.NoInput) (contract.Preferences, error) {
	file, declared, unread, err := p.declared(ctx)
	if err != nil {
		return contract.Preferences{}, err
	}
	shown := contract.Preferences{File: file, Keys: make([]contract.Preference, 0, len(preferences)), Unread: unread}
	for _, one := range preferences {
		value, from, err := p.resolved(ctx, declared, one)
		if err != nil {
			return contract.Preferences{}, err
		}
		shown.Keys = append(shown.Keys, contract.Preference{Name: one.name, Value: value, From: from, Summary: one.summary})
	}
	return shown, nil
}

func (p Preferences) resolved(ctx context.Context, declared map[string]string, one known) (string, string, error) {
	if value, named := declared[one.name]; named {
		return value, contract.FromMachinefile, nil
	}
	kept, found, err := p.Book.Get(ctx, one.name)
	if err != nil {
		return "", "", err
	}
	if found {
		return kept.Value, contract.FromMemory, nil
	}
	return one.value, contract.FromDefault, nil
}

// invariant: one preference is read by the same order as the whole document.
func (p Preferences) Get(ctx context.Context, name string) (value, from string, err error) {
	_, declared, _, err := p.declared(ctx)
	if err != nil {
		return "", "", err
	}
	for _, one := range preferences {
		if one.name == name {
			return p.resolved(ctx, declared, one)
		}
	}
	return "", contract.FromDefault, nil
}

// invariant: a preference the Machinefile this Mac follows gives is refused with the line to write there, since the
// file wins, and nothing is written; any other writes one row of the memory and nothing else.
func (p Preferences) Keep(ctx context.Context, name, value string) error {
	file, declared, _, err := p.declared(ctx)
	if err != nil {
		return err
	}
	if _, named := declared[name]; named {
		return contract.PreferenceDeclared.Of(file + ": " + contract.PreferencesKey + ": " + name + ": " + value)
	}
	document, err := json.Marshal(map[string]any{"kind": contract.PreferenceDocument.Kind, "value": value})
	if err != nil {
		return err
	}
	return p.Book.Put(ctx, name, document)
}

// invariant: the key `preferences` is planned like every key of a file, and its plan runs nothing on the machine:
// what is wrong under the key is refused at the plan, and a name the program does not read is not.
func (p Preferences) Key() extension.Key {
	return extension.Key{Name: contract.PreferencesKey, Plan: func(_ context.Context, _ extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
		_, _, err := p.read(wanted)
		return nil, err
	}}
}
