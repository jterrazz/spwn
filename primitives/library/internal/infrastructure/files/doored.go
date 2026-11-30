package files

import (
	"bytes"
	"context"
	"errors"
	"io"
	"io/fs"
	"path"
	"time"

	"spwn.sh/primitives/library/contract"
)

// value: the most bytes a file of the Library is read at.
const most = 1 << 20

// value: a folder held by the door, read as a tree: a file is read through the door alone, so a link, a file of a
// second name or a path outside is refused and never read.
type Doored struct {
	Folder contract.Folder
}

func (d Doored) Open(name string) (fs.File, error) {
	if !fs.ValidPath(name) {
		return nil, &fs.PathError{Op: "open", Path: name, Err: fs.ErrInvalid}
	}
	ctx := context.Background()
	read, err := d.Folder.Read(ctx, name, most)
	if err == nil {
		return &file{name: path.Base(name), Reader: bytes.NewReader(read), size: int64(len(read))}, nil
	}
	if errors.Is(err, contract.ErrNoFile) {
		return nil, &fs.PathError{Op: "open", Path: name, Err: fs.ErrNotExist}
	}
	names, listed := d.Folder.List(ctx, name)
	if listed != nil {
		return nil, &fs.PathError{Op: "open", Path: name, Err: err}
	}
	entries := make([]fs.DirEntry, len(names))
	for i, one := range names {
		_, folder := d.Folder.List(ctx, path.Join(name, one))
		entries[i] = entry{name: one, folder: folder == nil}
	}
	return &folder{name: path.Base(name), entries: entries}, nil
}

type file struct {
	*bytes.Reader
	name string
	size int64
}

func (f *file) Stat() (fs.FileInfo, error) { return info{name: f.name, size: f.size}, nil }
func (f *file) Close() error               { return nil }

type folder struct {
	name    string
	entries []fs.DirEntry
	read    int
}

func (f *folder) Stat() (fs.FileInfo, error) { return info{name: f.name, folder: true}, nil }
func (f *folder) Read([]byte) (int, error)   { return 0, &fs.PathError{Op: "read", Path: f.name, Err: fs.ErrInvalid} }
func (f *folder) Close() error               { return nil }

func (f *folder) ReadDir(n int) ([]fs.DirEntry, error) {
	left := f.entries[f.read:]
	if n <= 0 {
		f.read = len(f.entries)
		return left, nil
	}
	if len(left) == 0 {
		return nil, io.EOF
	}
	n = min(n, len(left))
	f.read += n
	return left[:n], nil
}

type entry struct {
	name   string
	folder bool
}

func (e entry) Name() string               { return e.name }
func (e entry) IsDir() bool                { return e.folder }
func (e entry) Type() fs.FileMode          { return info{folder: e.folder}.Mode().Type() }
func (e entry) Info() (fs.FileInfo, error) { return info{name: e.name, folder: e.folder}, nil }

type info struct {
	name   string
	size   int64
	folder bool
}

func (i info) Name() string { return i.name }
func (i info) Size() int64  { return i.size }
func (i info) Mode() fs.FileMode {
	if i.folder {
		return fs.ModeDir | 0o755
	}
	return 0o644
}
func (i info) ModTime() time.Time { return time.Time{} }
func (i info) IsDir() bool        { return i.folder }
func (i info) Sys() any           { return nil }
