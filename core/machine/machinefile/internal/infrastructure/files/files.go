package files

import (
	"context"
	"encoding/json"
	"errors"

	"go.yaml.in/yaml/v3"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/machinefile/contract"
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
	declared := map[string]any{}
	if err := yaml.Unmarshal(read.Bytes, &declared); err != nil {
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
