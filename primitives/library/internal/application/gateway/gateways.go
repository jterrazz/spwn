package gateway

import (
	"context"
	"errors"
	"io/fs"

	"spwn.sh/primitives/library/internal/domain"
)

var (
	ErrExists      = errors.New("the path already holds something")
	ErrTaken       = errors.New("a source of that name is followed at another address")
	ErrUnreachable = errors.New("the repository could not be reached or signed in to")
	ErrUnkept      = errors.New("this Mac keeps no shared source yet")
)

// value: the owner's own files, the source `yours`: read as a tree, and written only where nothing stands.
type Yours interface {
	Tree() fs.FS
	// value: where a file of his lies, as he would open it.
	Where(file string) string
	// invariant: a file is created where nothing stands, whole or not at all, and an existing path of his is never
	// written, whatever it holds: that is ErrExists.
	Create(file string, text []byte) error
	// value: a folder he names, read as a source, the current folder for a relative one.
	Folder(path string) (fs.FS, error)
}

// value: a shared source as it is followed.
type Source struct {
	Name    string
	Address string
	Folder  string
	Commit  string
}

// value: the shared sources this Mac follows, as the brick that keeps them answers them.
type Followed interface {
	List(ctx context.Context) ([]Source, error)
	Get(ctx context.Context, name string) (Source, bool, error)
	// invariant: a source is written in one step with what the memory holds: one of that name at another address,
	// added meanwhile, is never written over (ErrTaken), and the same one is written as it is now.
	Follow(ctx context.Context, source Source) error
	Forget(ctx context.Context, name string) error
}

// value: the copies of the shared sources this Mac holds, each by the name it is followed under.
type Copies interface {
	// invariant: git never asks anything at a terminal, and reaches the address over https or ssh alone: run with
	// `protocol.allow=never` and https and ssh allowed, `GIT_TERMINAL_PROMPT=0` and ssh in batch mode. A fetch that
	// fails is ErrUnreachable, and the copy is kept exactly as it was; a copy of another repository under that name is
	// replaced only once the new one is whole.
	Fetch(ctx context.Context, name string, address domain.Address) (commit string, err error)
	Changed(ctx context.Context, name, from, to string) ([]string, error)
	Tree(name, folder string) (fs.FS, error)
}
