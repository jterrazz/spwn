package process

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"go.yaml.in/yaml/v3"
)

// value: the file of the configuration, at the root of the project.
const File = "configuration.yaml"

// value: the configuration as this process finds it: the file of its project, and its environment.
// invariant: this is the one place of the program that reads a variable of the environment.
type Configuration struct {
	Root string
}

func (c Configuration) File() (map[string]map[string]string, error) {
	raw, err := os.ReadFile(filepath.Join(c.Root, File))
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var sections map[string]map[string]string
	if err := yaml.Unmarshal(raw, &sections); err != nil {
		return nil, fmt.Errorf("%s is not sections of keys: %w", File, err)
	}
	return sections, nil
}

func (c Configuration) Variable(name string) (string, bool) {
	return os.LookupEnv(name)
}
