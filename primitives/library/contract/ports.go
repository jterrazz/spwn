package contract

import (
	"context"
	"errors"
)

// value: a folder the Library reads and writes below, as the program hands it: held by the door of the files of
// this computer, so a link is refused and never followed, and nothing outside it is reached.
type Folder interface {
	// value: the names right under a folder, sorted; ErrNoFolder when it is not there.
	List(ctx context.Context, folder string) ([]string, error)
	// value: the bytes of a file, at most most; ErrNoFile when it is not there.
	Read(ctx context.Context, name string, most int) ([]byte, error)
	// invariant: a file is made where nothing stands, whole or not at all, in a folder made with its parents first;
	// a path that holds anything is ErrExists and is left as it was.
	Create(ctx context.Context, name string, data []byte) error
}

var (
	ErrNoFolder = errors.New("no folder there")
	ErrNoFile   = errors.New("no file there")
	ErrExists   = errors.New("the path already holds something")
)

// value: a shared source as the memory keeps it.
type Source struct {
	Name    string
	Address string
	Folder  string
	Commit  string
}

// value: the shared sources this Mac follows, kept by the brick that composes the Library; the Library keeps no
// record itself.
type Record interface {
	List(ctx context.Context) ([]Source, error)
	Get(ctx context.Context, name string) (Source, bool, error)
	// invariant: one of that name at another address is never written over, and is ErrTaken.
	Follow(ctx context.Context, source Source) error
	Forget(ctx context.Context, name string) error
}

var ErrTaken = errors.New("a source of that name is followed at another address")

// value: git as the program hands it, each step one fixed command on a copy an absolute path names.
type Git interface {
	Clone(ctx context.Context, address, into string) error
	Fetch(ctx context.Context, address, copy string) (commit string, err error)
	Checkout(ctx context.Context, copy, commit string) error
	Head(ctx context.Context, copy string) (commit string, err error)
	Changed(ctx context.Context, copy, from, to string) ([]string, error)
}

// value: where the copies of the shared sources are kept, one folder each by its name: the absolute path git is
// handed, and each copy read through the door once it is laid.
type Copies struct {
	// value: the absolute path of the folder of the copies.
	At string
	// value: one copy's folder, read through the door, opened on its absolute path; ErrNoFolder when it is not there.
	Open func(path string) (Folder, error)
}
