package files

import (
	"context"
	"errors"
	"io/fs"
	"path/filepath"

	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application/gateway"
)

// value: the owner's own files, in the folder of his project, read and written through the door: one folder per
// kind, one file per thing. Root is where his folder lies, which a file of his is shown at.
type Yours struct {
	Root  string
	Files contract.Folder
	Open  func(path string) (contract.Folder, error)
}

func (y Yours) Tree() fs.FS { return Doored{Folder: y.Files} }

func (y Yours) Where(file string) string { return filepath.Join(y.Root, filepath.FromSlash(file)) }

// invariant: a folder he names is opened through the door, relative to the folder of his project; a link inside it
// is refused, never followed.
func (y Yours) Folder(folder string) (fs.FS, error) {
	if !filepath.IsAbs(folder) {
		folder = filepath.Join(y.Root, folder)
	}
	opened, err := y.Open(folder)
	if errors.Is(err, contract.ErrNoFolder) {
		return nil, fs.ErrNotExist
	}
	if err != nil {
		return nil, err
	}
	return Doored{Folder: opened}, nil
}

// invariant: the file is made, never opened: a path that holds anything, a file, a folder or a link, is ErrExists
// and is left as it was, and the write stays inside his folder.
func (y Yours) Create(file string, text []byte) error {
	err := y.Files.Create(context.Background(), file, text)
	if errors.Is(err, contract.ErrExists) {
		return gateway.ErrExists
	}
	return err
}
