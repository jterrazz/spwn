package files

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"

	"go.yaml.in/yaml/v3"
)

// value: the Machinefiles of a project folder, written as YAML. The zero value is the current folder.
type Project struct {
	Root string
}

func (p Project) Read(name string) (map[string]json.RawMessage, bool, error) {
	raw, err := os.ReadFile(filepath.Join(p.Root, name))
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	declared := map[string]any{}
	if err := yaml.Unmarshal(raw, &declared); err != nil {
		return nil, true, err
	}
	keys := make(map[string]json.RawMessage, len(declared))
	for key, document := range declared {
		if keys[key], err = json.Marshal(document); err != nil {
			return nil, true, err
		}
	}
	return keys, true, nil
}
