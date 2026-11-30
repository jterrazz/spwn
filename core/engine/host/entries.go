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

// invariant: an entry is `store/<kind>/<name>/entry.yaml`. The project's own entry wins over the one the extension
// ships under the same name, and every entry is one its kind accepts, or none is answered.
func Entries(kind extension.Kind, project fs.FS) ([]extension.Entry, error) {
	var entries []extension.Entry
	for _, shelf := range []fs.FS{project, kind.Shipped} {
		if shelf == nil {
			continue
		}
		folders, err := fs.ReadDir(shelf, "store/"+kind.Name)
		if err != nil && !errors.Is(err, fs.ErrNotExist) {
			return nil, err
		}
		for _, folder := range folders {
			if slices.ContainsFunc(entries, func(entry extension.Entry) bool { return entry.Name == folder.Name() }) {
				continue
			}
			document, err := entry(shelf, kind, folder.Name())
			if err != nil {
				return nil, fmt.Errorf("store/%s/%s: %w", kind.Name, folder.Name(), err)
			}
			entries = append(entries, extension.Entry{Name: folder.Name(), Document: document})
		}
	}
	slices.SortFunc(entries, func(a, b extension.Entry) int { return strings.Compare(a.Name, b.Name) })
	return entries, nil
}

func entry(shelf fs.FS, kind extension.Kind, name string) (json.RawMessage, error) {
	raw, err := fs.ReadFile(shelf, "store/"+kind.Name+"/"+name+"/entry.yaml")
	if err != nil {
		return nil, err
	}
	fields := map[string]any{}
	if err := yaml.Unmarshal(raw, &fields); err != nil {
		return nil, err
	}
	if fields["kind"] != kind.Name || fields["name"] != name {
		return nil, errors.New("it does not declare its own kind and name")
	}
	delete(fields, "kind")
	document, err := json.Marshal(fields)
	if err != nil {
		return nil, err
	}
	return document, kind.Accepts(document)
}
