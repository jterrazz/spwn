package contract

import "context"

// value: one program to run: what it is, what it is told, where, with what, and how much of its answer is kept.
type Command struct {
	// value: an absolute path, or a bare name found on the PATH of Env and nowhere else.
	Program string
	Args    []string
	// value: the folder it runs in, an absolute path; empty is the folder of the engine.
	Dir string
	// invariant: the whole environment of the child: nothing of the engine's own is added to it.
	Env []string
	// value: the most bytes kept of what it says, its output and its errors together; zero is a mebibyte.
	Most int
}

// value: what a program that ran answered, and how it ended.
type Ran struct {
	Output string
	Errors string
	Exit   int
}

// value: the one door a program of a computer is run through.
type Runner interface {
	// invariant: a program that ran and failed is an answer, with its exit status; an error is a program that could
	// not run, was interrupted, or said more than its bound. It returns once every process it started has ended, and
	// it never waits on a question: what the program reads is empty.
	Run(ctx context.Context, command Command) (Ran, error)
}

// value: a file as it was read: whether it was there, and the sum of its bytes, which a write and a removal hold
// against what is there when they act.
type Seen struct {
	There bool
	Sum   string
}

// value: a file read, its bytes and what was seen of it.
type Read struct {
	Bytes []byte
	Seen  Seen
}

// value: a mode of a file, its nine bits of permission.
type Permissions uint32

// value: what a name right under a folder holds, as it is there: a link is a link, never what it names.
type Kind string

const (
	KindFile   Kind = "file"
	KindFolder Kind = "folder"
	KindLink   Kind = "link"
	// value: a pipe, a socket or a device.
	KindOther Kind = "other"
)

// value: one name right under a folder, and what it holds.
type Listed struct {
	Name string
	Kind Kind
}

// value: how much an archive may hold: in all, in one entry, and in entries.
type Bounds struct {
	Most     int64
	MostEach int64
	Entries  int
}

// invariant: the one door the files of a computer are read and written through, below one folder, its root. The root
// is the folder that was opened, known by its identity and never by its path: a root moved, replaced or swapped for a
// link since is refused, so nothing read or written ever leaves it.
type Files interface {
	// invariant: a name is a clean path below the root, never absolute and never climbing; no link is followed on its
	// way, a file of a second name is refused, which may be outside the root, and a file past most bytes is refused
	// without being read whole.
	Read(ctx context.Context, name string, most int) (Read, error)
	// invariant: the file is replaced whole, or left as it was. It is refused when what is there is not what was
	// seen, when it has a second name, when it or its folder is not the owner's, when others can write its folder, and
	// when its folder is not there: a write makes no folder. A file kept keeps its mode; a new one takes mode.
	Write(ctx context.Context, name string, data []byte, mode Permissions, seen Seen) error
	// invariant: a plain file is removed when what is there is what was seen, and nothing else is ever removed.
	Remove(ctx context.Context, name string, seen Seen) error
	// invariant: the archive lands whole at into, a name nothing holds, or nothing lands: every entry is a plain file
	// or a folder under a clean name, and what is read of it, in all and in each entry, is held to its bounds.
	Unpack(ctx context.Context, archive []byte, into string, bounds Bounds) error
	// invariant: the names right under a folder, sorted, each with what it holds; the folder is reached as a file is,
	// with no link followed, and only by the name it has: a name that differs from it in case reaches nothing.
	List(ctx context.Context, folder string) ([]Listed, error)
	// invariant: a folder is removed whole, or nothing of it is: it is reached as List reaches it, the owner's in a
	// folder closed to others, and everything under it is the owner's and on its file system, judged before anything
	// goes. A link under it is removed and never followed; nothing outside it is ever removed.
	Discard(ctx context.Context, folder string) error
}
