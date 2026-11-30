package host

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"slices"
	"strings"

	"go.yaml.in/yaml/v3"

	"spwn.sh/core/extension"
)

// invariant: an entry is one file, `store/<kind>/<name>.yaml`, named by its file and declaring its kind alone, and
// its document is handed with that name under `name`; a folder beside it only carries its files. Nothing replaces an entry by its name: an entry of the project under the
// name of one the extension ships is refused, and every entry is one its kind accepts, or none is answered.
func Entries(kind extension.Kind, project fs.FS) ([]extension.Entry, error) {
	var entries []extension.Entry
	for _, shelf := range []fs.FS{project, kind.Shipped} {
		if shelf == nil {
			continue
		}
		files, err := fs.ReadDir(shelf, "store/"+kind.Name)
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return nil, err
		}
		for _, file := range files {
			name, isEntry := strings.CutSuffix(file.Name(), ".yaml")
			if file.IsDir() || !isEntry {
				continue
			}
			if slices.ContainsFunc(entries, func(entry extension.Entry) bool { return entry.Name == name }) {
				return nil, fmt.Errorf("store/%s/%s.yaml: the extension ships an entry of that name, and nothing replaces one by its name: give yours another", kind.Name, name)
			}
			document, err := entry(shelf, kind, name)
			if err != nil {
				return nil, fmt.Errorf("store/%s/%s.yaml: %w", kind.Name, name, err)
			}
			entries = append(entries, extension.Entry{Name: name, Document: document})
		}
	}
	slices.SortFunc(entries, func(a, b extension.Entry) int { return strings.Compare(a.Name, b.Name) })
	return entries, nil
}

func entry(shelf fs.FS, kind extension.Kind, name string) (json.RawMessage, error) {
	raw, err := fs.ReadFile(shelf, "store/"+kind.Name+"/"+name+".yaml")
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
