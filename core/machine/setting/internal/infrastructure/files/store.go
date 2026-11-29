package files

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"

	"go.yaml.in/yaml/v3"

	"spwn.sh/core/machine/setting/internal/domain"
)

// value: the settings of a project folder: the ones the plugins of its store hold, each declared in the
// `store/plugins/<plugin>/entry.yaml` of the plugin that holds it, and the values kept in
// `.spwn/settings/<machine>.json`. The zero value is the current folder.
type Store struct {
	Root string
}

func (s Store) Setting(name string) (domain.Declared, bool, error) {
	plugins, err := filepath.Glob(filepath.Join(s.Root, "store", "plugins", "*", "entry.yaml"))
	if err != nil {
		return domain.Declared{}, false, err
	}
	for _, plugin := range plugins {
		var entry struct {
			Settings []struct {
				Name   string   `yaml:"name"`
				Values []string `yaml:"values"`
			} `yaml:"settings"`
		}
		raw, err := os.ReadFile(plugin)
		if err == nil {
			err = yaml.Unmarshal(raw, &entry)
		}
		if err != nil {
			return domain.Declared{}, false, err
		}
		for _, held := range entry.Settings {
			if held.Name == name {
				return domain.Declared{Name: name, Values: held.Values}, true, nil
			}
		}
	}
	return domain.Declared{}, false, nil
}

func (s Store) Set(machine, name, value string) error {
	values, err := s.values(machine)
	if err != nil {
		return err
	}
	values[name] = value
	return s.write(machine, values)
}

func (s Store) Get(machine, name string) (string, bool, error) {
	values, err := s.values(machine)
	value, set := values[name]
	return value, set, err
}

func (s Store) Unset(machine, name string) error {
	values, err := s.values(machine)
	if err != nil {
		return err
	}
	delete(values, name)
	return s.write(machine, values)
}

func (s Store) file(machine string) string {
	return filepath.Join(s.Root, ".spwn", "settings", machine+".json")
}

func (s Store) values(machine string) (map[string]string, error) {
	values := map[string]string{}
	raw, err := os.ReadFile(s.file(machine))
	if errors.Is(err, fs.ErrNotExist) {
		return values, nil
	}
	if err == nil {
		err = json.Unmarshal(raw, &values)
	}
	return values, err
}

func (s Store) write(machine string, values map[string]string) error {
	raw, err := json.MarshalIndent(values, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(s.file(machine)), 0o755); err != nil {
		return err
	}
	return os.WriteFile(s.file(machine), append(raw, '\n'), 0o644)
}
