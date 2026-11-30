package files

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"strings"

	"go.yaml.in/yaml/v3"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machinefile/contract"
	"spwn.sh/core/machine/machinefile/internal/domain"
)

// value: the most bytes of a Machinefile that is read.
const most = 1 << 20

// value: the Machinefiles of a project, written as YAML, read through the door below the project's folder alone.
type Project struct {
	Files system.Files
}

func (p Project) Read(ctx context.Context, name string) (map[string]json.RawMessage, bool, error) {
	read, err := p.Files.Read(ctx, name, most)
	var refused *failure.Error
	switch {
	case errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code):
		return nil, false, nil
	case err != nil:
		return nil, true, contract.Unreadable.Because("", err)
	}
	return keyed(read.Bytes)
}

func keyed(read []byte) (map[string]json.RawMessage, bool, error) {
	declared := map[string]any{}
	if err := yaml.Unmarshal(read, &declared); err != nil {
		return nil, true, err
	}
	keys := make(map[string]json.RawMessage, len(declared))
	for key, document := range declared {
		raw, err := json.Marshal(document)
		if err != nil {
			return nil, true, err
		}
		keys[key] = raw
	}
	return keys, true, nil
}

// value: a Machinefile of the Library by its name, as the program reads it: its bytes, and whether its source holds
// it.
type Library func(ctx context.Context, name string) (raw []byte, found bool, err error)

// value: the Machinefiles a word names, read where it says: a Library name from the Library, any other word as a path
// of the project, through the door below its folder.
type Sourced struct {
	Project Project
	Library Library
}

// invariant: a Library name is read from the Library alone, never from the project, and a path from the project
// alone, `./` before it said and left: `./dev` is the project's `dev`. A file of the Library says its kind and its summary, the Library's own words, which no key owns: one of
// another kind than `machinefile` is refused, and the two are left out of what it declares. With no Library, a
// Library name is a file nobody gives.
func (s Sourced) Read(ctx context.Context, name string) (map[string]json.RawMessage, bool, error) {
	if !domain.Library(name) {
		return s.Project.Read(ctx, strings.TrimPrefix(name, "./"))
	}
	if s.Library == nil {
		return nil, false, nil
	}
	raw, found, err := s.Library(ctx, name)
	if err != nil || !found {
		return nil, found, err
	}
	keys, _, err := keyed(raw)
	if err != nil {
		return nil, true, err
	}
	if kind := string(keys["kind"]); kind != `"machinefile"` {
		return nil, true, errors.New(name + ": a file of the Library whose kind is " + cmp.Or(kind, "none") + ", where a Machinefile says `kind: machinefile`")
	}
	delete(keys, "kind")
	delete(keys, "summary")
	return keys, true, nil
}
