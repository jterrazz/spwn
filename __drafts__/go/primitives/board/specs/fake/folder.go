package fake

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"path"
	"slices"

	"spwn.sh/primitives/board/contract"
)

// value: the folders of a world where only the named projects exist, kept in memory and held to what was read as
// the door holds them: a write against what is no longer there is refused, and a write makes no folder.
type Folders struct {
	projects map[string]*folder
}

func NewFolders(projects ...string) *Folders {
	f := &Folders{projects: map[string]*folder{}}
	for _, project := range projects {
		f.projects[project] = &folder{files: map[string][]byte{}, made: map[string]bool{".": true}}
	}
	return f
}

func (f *Folders) Opens(project string) (contract.Folder, bool, error) {
	opened, there := f.projects[project]
	if !there {
		return nil, false, nil
	}
	return opened, true, nil
}

type folder struct {
	files map[string][]byte
	made  map[string]bool
}

func (f *folder) Read(_ context.Context, name string, most int) (contract.Held, error) {
	data, there := f.files[name]
	if len(data) > most {
		return contract.Held{}, errors.New(name + " is past its bound")
	}
	return contract.Held{Bytes: slices.Clone(data), There: there, Sum: sum(data)}, nil
}

func (f *folder) Write(_ context.Context, name string, data []byte, _ uint32, held contract.Held) error {
	now, there := f.files[name]
	switch {
	case !f.made[path.Dir(name)]:
		return errors.New(name + ": its folder is not there")
	case there != held.There || there && sum(now) != held.Sum:
		return errors.New(name + " changed since it was read")
	}
	f.files[name] = slices.Clone(data)
	return nil
}

func (f *folder) Make(_ context.Context, name string) error {
	for ; name != "." && name != "/"; name = path.Dir(name) {
		f.made[name] = true
	}
	return nil
}

func sum(data []byte) string {
	summed := sha256.Sum256(data)
	return hex.EncodeToString(summed[:])
}
