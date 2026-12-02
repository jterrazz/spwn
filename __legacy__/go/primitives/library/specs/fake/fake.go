package fake

import (
	"context"
	"errors"
	"io/fs"
	"maps"
	"path"
	"slices"
	"testing/fstest"

	"spwn.sh/primitives/library/internal/application/gateway"
	"spwn.sh/primitives/library/internal/domain"
)

// value: the failure a broken fake answers with.
var ErrOnFire = errors.New("the disk is on fire")

// value: the owner's files in memory, rooted at `/yours`. A write to a path that holds anything is ErrExists, and the
// path is left as it was; Broken fails every write.
type Yours struct {
	Files   fstest.MapFS
	Folders map[string]fstest.MapFS
	Broken  bool
}

func NewYours(files map[string]string) *Yours {
	y := &Yours{Files: fstest.MapFS{}, Folders: map[string]fstest.MapFS{}}
	for name, text := range files {
		y.Files[name] = &fstest.MapFile{Data: []byte(text)}
	}
	return y
}

func (y *Yours) Tree() fs.FS { return y.Files }

func (y *Yours) Where(file string) string { return path.Join("/yours", file) }

func (y *Yours) Folder(folder string) (fs.FS, error) {
	if tree, found := y.Folders[folder]; found {
		return tree, nil
	}
	return nil, fs.ErrNotExist
}

func (y *Yours) Create(file string, text []byte) error {
	if y.Broken {
		return ErrOnFire
	}
	if _, err := fs.Stat(y.Files, file); err == nil {
		return gateway.ErrExists
	}
	y.Files[file] = &fstest.MapFile{Data: slices.Clone(text)}
	return nil
}

// value: the sources followed, in memory, keyed by name; Broken fails every read and write.
type Followed struct {
	Sources map[string]gateway.Source
	Broken  bool
}

func NewFollowed(sources ...gateway.Source) *Followed {
	f := &Followed{Sources: map[string]gateway.Source{}}
	for _, one := range sources {
		f.Sources[one.Name] = one
	}
	return f
}

func (f *Followed) List(context.Context) ([]gateway.Source, error) {
	if f.Broken {
		return nil, ErrOnFire
	}
	var listed []gateway.Source
	for _, name := range slices.Sorted(maps.Keys(f.Sources)) {
		listed = append(listed, f.Sources[name])
	}
	return listed, nil
}

func (f *Followed) Get(_ context.Context, name string) (gateway.Source, bool, error) {
	if f.Broken {
		return gateway.Source{}, false, ErrOnFire
	}
	one, found := f.Sources[name]
	return one, found, nil
}

func (f *Followed) Follow(_ context.Context, source gateway.Source) error {
	if f.Broken {
		return ErrOnFire
	}
	if held, found := f.Sources[source.Name]; found && !domain.Address(held.Address).Same(domain.Address(source.Address)) {
		return gateway.ErrTaken
	}
	f.Sources[source.Name] = source
	return nil
}

func (f *Followed) Forget(_ context.Context, name string) error {
	if f.Broken {
		return ErrOnFire
	}
	delete(f.Sources, name)
	return nil
}

// value: one repository a fake can reach: its commits in order, each the files it holds and which of them changed.
type Repository struct {
	Commits []Commit
}

type Commit struct {
	ID      string
	Files   fstest.MapFS
	Changed []string
}

// value: the copies of the shared sources, in memory. An address no repository answers is ErrUnreachable, and the copy
// held under the name is kept as it was.
type Copies struct {
	Reachable map[string]*Repository
	Held      map[string]Commit
}

func NewCopies() *Copies {
	return &Copies{Reachable: map[string]*Repository{}, Held: map[string]Commit{}}
}

func (c *Copies) Fetch(_ context.Context, name string, address domain.Address) (string, error) {
	repository, found := c.Reachable[string(address)]
	if !found || len(repository.Commits) == 0 {
		return "", gateway.ErrUnreachable
	}
	last := repository.Commits[len(repository.Commits)-1]
	c.Held[name] = last
	return last.ID, nil
}

func (c *Copies) Changed(_ context.Context, name, from, to string) ([]string, error) {
	changed := []string{}
	if from == to {
		return changed, nil
	}
	return append(changed, c.Held[name].Changed...), nil
}

func (c *Copies) Tree(name, folder string) (fs.FS, error) {
	held, found := c.Held[name]
	if !found {
		return nil, fs.ErrNotExist
	}
	if folder == "" {
		return held.Files, nil
	}
	return fs.Sub(held.Files, folder)
}
