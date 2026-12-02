package process

import (
	"context"
	"errors"
	"fmt"
	"os"

	"go.yaml.in/yaml/v3"

	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the file of the configuration, at the root of the project.
const File = "configuration.yaml"

// value: the most bytes the file of the configuration is read at.
const mostFile = 1 << 20

// value: the configuration as this process finds it: the file of its project, read through the door of its files,
// and its environment.
// invariant: this is the one place of the program that reads a variable of the environment.
type Configuration struct {
	Files contract.Files
}

func (c Configuration) File() (map[string]map[string]string, error) {
	read, err := c.Files.Read(context.Background(), File, mostFile)
	var refused *failure.Error
	switch {
	case errors.As(err, &refused) && refused.Mode.Code == contract.NoFile.Code:
		return nil, nil
	case err != nil:
		return nil, err
	}
	var sections map[string]map[string]string
	if err := yaml.Unmarshal(read.Bytes, &sections); err != nil {
		return nil, fmt.Errorf("%s is not sections of keys: %w", File, err)
	}
	return sections, nil
}

func (c Configuration) Variable(name string) (string, bool) {
	return os.LookupEnv(name)
}
