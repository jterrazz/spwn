package host

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"slices"
	"strings"

	"go.yaml.in/yaml/v3"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
)

// value: the most bytes an entry is read at.
const mostEntry = 1 << 20

// value: a shelf of entries: the names under one of its folders, and the bytes of one of its files.
type shelf struct {
	names func(folder string) ([]string, error)
	read  func(name string) ([]byte, error)
}

// value: the project's own shelf, read through the door of its files below its folder.
func door(ctx context.Context, project system.Files) shelf {
	return shelf{
		names: func(folder string) ([]string, error) {
			names, err := project.List(ctx, folder)
			var refused *failure.Error
			if errors.As(err, &refused) && refused.Mode.Code == system.NoFolder.Code {
				return nil, nil
			}
			return names, err
		},
		read: func(name string) ([]byte, error) {
			read, err := project.Read(ctx, name, mostEntry)
			return read.Bytes, err
		},
	}
}

// value: the shelf an extension ships, the files it embeds.
func shipped(files fs.FS) shelf {
	return shelf{
		names: func(folder string) ([]string, error) {
			entries, err := fs.ReadDir(files, folder)
			if errors.Is(err, fs.ErrNotExist) {
				return nil, nil
			}
			var names []string
			for _, entry := range entries {
				if !entry.IsDir() {
					names = append(names, entry.Name())
				}
			}
			return names, err
		},
		read: func(name string) ([]byte, error) { return fs.ReadFile(files, name) },
	}
}

// invariant: an entry is one file, `store/<kind>/<name>.yaml`, named by its file and declaring its kind alone, and
// its document is handed with that name under `name`; a folder beside it only carries its files. Nothing replaces an
// entry by its name: an entry of the project under the name of one the extension ships is refused, and every entry is
// one its kind accepts, or none is answered. The project's entries are read through the door of its files alone; with
// no door, the shipped ones are the only shelf.
func Entries(ctx context.Context, kind extension.Kind, project system.Files) ([]extension.Entry, error) {
	var shelves []shelf
	if project != nil {
		shelves = append(shelves, door(ctx, project))
	}
	if kind.Shipped != nil {
		shelves = append(shelves, shipped(kind.Shipped))
	}
	var entries []extension.Entry
	for _, on := range shelves {
		files, err := on.names("store/" + kind.Name)
		if err != nil {
			return nil, err
		}
		for _, file := range files {
			name, isEntry := strings.CutSuffix(file, ".yaml")
			if !isEntry {
				continue
			}
			if slices.ContainsFunc(entries, func(entry extension.Entry) bool { return entry.Name == name }) {
				return nil, fmt.Errorf("store/%s/%s.yaml: the extension ships an entry of that name, and nothing replaces one by its name: give yours another", kind.Name, name)
			}
			document, err := entry(on, kind, name)
			if err != nil {
				return nil, fmt.Errorf("store/%s/%s.yaml: %w", kind.Name, name, err)
			}
			entries = append(entries, extension.Entry{Name: name, Document: document})
		}
	}
	slices.SortFunc(entries, func(a, b extension.Entry) int { return strings.Compare(a.Name, b.Name) })
	return entries, nil
}

func entry(on shelf, kind extension.Kind, name string) (json.RawMessage, error) {
	raw, err := on.read("store/" + kind.Name + "/" + name + ".yaml")
	if err != nil {
		return nil, err
	}
	fields := map[string]any{}
	if err := yaml.Unmarshal(raw, &fields); err != nil {
		return nil, err
	}
	if fields["kind"] != kind.Name {
		return nil, errors.New("it does not declare its own kind")
	}
	if _, named := fields["name"]; named {
		return nil, errors.New("`name` is no key of an entry: it is named by its file, so remove the line")
	}
	delete(fields, "kind")
	fields["name"] = name
	document, err := json.Marshal(fields)
	if err != nil {
		return nil, err
	}
	return document, kind.Accepts(document)
}
