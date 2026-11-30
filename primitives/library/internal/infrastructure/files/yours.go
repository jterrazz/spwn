package files

import (
	"errors"
	"io/fs"
	"os"
	"path"
	"path/filepath"

	"spwn.sh/primitives/library/internal/application/gateway"
)

// value: the owner's own files, in the folder of his project: one folder per kind, one file per thing.
type Yours struct {
	Root string
}

func (y Yours) Tree() fs.FS { return os.DirFS(y.Root) }

func (y Yours) Where(file string) string { return filepath.Join(y.Root, filepath.FromSlash(file)) }

func (y Yours) Folder(folder string) (fs.FS, error) {
	if _, err := os.Stat(folder); err != nil {
		return nil, err
	}
	return os.DirFS(folder), nil
}

// invariant: the file is opened to be made, never to be opened: a path that holds anything, a file, a folder or a
// link, is ErrExists and is left as it was; the write stays inside his folder, and a file that cannot be written
// whole is removed.
func (y Yours) Create(file string, text []byte) error {
	root, err := os.OpenRoot(y.Root)
	if err != nil {
		return err
	}
	defer root.Close()
	if err := root.MkdirAll(path.Dir(file), 0o755); err != nil {
		return err
	}
	made, err := root.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if errors.Is(err, fs.ErrExist) {
		return gateway.ErrExists
	}
	if err != nil {
		return err
	}
	_, err = made.Write(text)
	if closed := made.Close(); err == nil {
		err = closed
	}
	if err != nil {
		_ = root.Remove(file)
	}
	return err
}
