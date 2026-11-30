package process

import (
	"context"
	"errors"
	"maps"
	"slices"

	"go.yaml.in/yaml/v3"

	engine "spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the most bytes the preferences file is read at.
const mostPreferences = 1 << 20

// value: the preferences file of the owner, read through the door opened on his home, at its path from there.
type Preferences struct {
	Home func() (contract.Files, error)
	Path string
}

// invariant: the file is read and never written; a file or a folder on its way that is not there is no file, and a
// file that is not one line per name is refused whole.
func (p Preferences) Names(ctx context.Context) ([]string, bool, error) {
	home, err := p.Home()
	if err != nil {
		return nil, false, engine.UnreadablePreferences.Because(p.Path, err)
	}
	read, err := home.Read(ctx, p.Path, mostPreferences)
	var refused *failure.Error
	switch {
	case errors.As(err, &refused) && (refused.Mode.Code == contract.NoFile.Code || refused.Mode.Code == contract.NoFolder.Code):
		return nil, false, nil
	case err != nil:
		return nil, false, engine.UnreadablePreferences.Because(p.Path, err)
	}
	var said map[string]any
	if err := yaml.Unmarshal(read.Bytes, &said); err != nil {
		return nil, false, engine.BadPreferences.Because(p.Path, err)
	}
	return slices.Sorted(maps.Keys(said)), true, nil
}
