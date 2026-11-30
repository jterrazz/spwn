package files

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"go.yaml.in/yaml/v3"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/setting/internal/domain"
)

// value: the most bytes a declaration or a file of values is read at.
const most = 1 << 20

// value: the settings of a project folder, read and written through the door of its files: the ones the plugins of
// its store hold, each declared in the `store/plugins/<plugin>.yaml` of the plugin that holds it, and the values
// kept in `.spwn/settings/<machine>.json`.
type Store struct {
	Files system.Files
}

// value: the folder the values of each machine are kept in.
const values = ".spwn/settings"

func (s Store) Setting(name string) (domain.Declared, bool, error) {
	ctx := context.Background()
	plugins, err := s.Files.List(ctx, "store/plugins")
	if absent(err) {
		return domain.Declared{}, false, nil
	}
	if err != nil {
		return domain.Declared{}, false, err
	}
	for _, plugin := range plugins {
		if !strings.HasSuffix(plugin, ".yaml") {
			continue
		}
		var entry struct {
			Settings []struct {
				Name   string   `yaml:"name"`
				Values []string `yaml:"values"`
			} `yaml:"settings"`
		}
		read, err := s.Files.Read(ctx, "store/plugins/"+plugin, most)
		if absent(err) {
			continue
		}
		if err == nil {
			err = yaml.Unmarshal(read.Bytes, &entry)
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
	kept, seen, err := s.values(machine)
	if err != nil {
		return err
	}
	kept[name] = value
	return s.write(machine, kept, seen)
}

func (s Store) Get(machine, name string) (string, bool, error) {
	kept, _, err := s.values(machine)
	value, set := kept[name]
	return value, set, err
}

func (s Store) Unset(machine, name string) error {
	kept, seen, err := s.values(machine)
	if err != nil {
		return err
	}
	delete(kept, name)
	return s.write(machine, kept, seen)
}

func (s Store) file(machine string) string {
	return values + "/" + machine + ".json"
}

func (s Store) values(machine string) (map[string]string, system.Seen, error) {
	kept := map[string]string{}
	read, err := s.Files.Read(context.Background(), s.file(machine), most)
	if absent(err) {
		return kept, system.Seen{}, nil
	}
	if err == nil {
		err = json.Unmarshal(read.Bytes, &kept)
	}
	return kept, read.Seen, err
}

// invariant: the values of a machine are replaced whole, held against what was read of them.
func (s Store) write(machine string, kept map[string]string, seen system.Seen) error {
	raw, err := json.MarshalIndent(kept, "", "  ")
	if err != nil {
		return err
	}
	ctx := context.Background()
	if err := s.Files.Make(ctx, values); err != nil {
		return err
	}
	return s.Files.Write(ctx, s.file(machine), append(raw, '\n'), 0o644, seen)
}

// value: whether the door said the name is not there, the file or a folder on its way.
func absent(err error) bool {
	var refused *failure.Error
	return errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code)
}
