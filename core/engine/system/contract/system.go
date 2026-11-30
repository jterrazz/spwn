package contract

import (
	"context"

	"spwn.sh/core/kernel/secret"
)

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
	// value: what the program reads on its standard input, held as a secret so that no print of the command shows
	// it; an empty one is nothing to read. A secret a program is told travels here, never in Args, where any process
	// of the computer reads it.
	Input secret.Value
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
	// it never waits on a question: what the program reads is its Input, and nothing past it.
	Run(ctx context.Context, command Command) (Ran, error)
}

// value: the one door a program is run through at the terminal of the person who typed the command: an editor he
// types in until he closes it.
type Attended interface {
	// invariant: the program is found as Run finds it, on the PATH of its environment alone, and handed that
	// environment alone; it reads and writes this process's own terminal, in its process group, so what the person
	// types reaches it and a signal from the terminal reaches it as it reaches this process, and nothing it says is
	// kept. It returns once the program ended: a program that ran is its exit status, whatever it is; an error is a
	// program that could not run, or ended by a signal.
	Attend(ctx context.Context, command Command) (exit int, err error)
}

// value: the session of a terminal a process runs in: the id of its session, which every process of that terminal
// shares, a subshell included, and the device of the terminal that controls it.
type Session struct {
	ID     int
	Device uint64
}

// value: the sessions of the terminals of this computer, read through the one door.
type Sessions interface {
	// invariant: the session this process runs in, found when its standard input or its stream of errors is a
	// terminal, read in that order; a process with neither, run from a pipe or by a service, is in none.
	Here() (Session, bool)
	// invariant: a session runs while the process that leads it does; one whose leader ended is gone.
	Alive(id int) bool
}

// value: the one door a run as root goes through: one authorization for the admin steps of one plan, asked once
// before the first of them runs, and ended with the plan.
type RootPort interface {
	// invariant: the steps are every admin step of the plan, named before any runs, each with the words a person
	// approves and the exact command run as root; a refusal is an error and nothing has run as root.
	Authorize(ctx context.Context, steps []Admin) (Authorized, error)
}

// value: one admin step of a plan, as the owner approves it: its words, and the command it runs as root, exactly.
type Admin struct {
	Does    string
	Command Command
}

// value: an authorization held for one plan.
type Authorized interface {
	// invariant: the command runs as root and asks nothing: one that would ask fails, and nothing asks a second time.
	// A command that is not one of the plan's admin steps, word for word, is refused and nothing runs.
	Run(ctx context.Context, command Command) (Ran, error)
	// invariant: it gives the authorization back, whatever the plan did; once ended, nothing runs as root by it, and
	// ending it again does nothing.
	End(ctx context.Context) error
}

// value: a program installed on this computer as the door reads it, never running it: the file its links lead to,
// who owns that file, its nine bits of permission, its first bytes, at most four, and which file and which folder it
// is, so a later read says whether either was replaced, and who owns that folder and its nine bits of permission.
type Installed struct {
	Path              string
	Owner             Owner
	Permissions       Permissions
	Head              []byte
	File              Identity
	Folder            Identity
	FolderOwner       Owner
	FolderPermissions Permissions
}

// value: which file or folder of the computer a path led to when it was read: its device and its inode.
type Identity struct {
	Device uint64
	Inode  uint64
}

// value: who owns a file: the system's root, the account the engine runs as, or another account.
type Owner string

const (
	Root  Owner = "root"
	Self  Owner = "self"
	Other Owner = "other"
)

// value: the one door a program installed on this computer is read through before anything runs it.
type Installs interface {
	// invariant: path is absolute and clean; its links are followed to the file they lead to, which is read only
	// when it is a plain file, and never past its first four bytes. A path nothing is at answers not there, and no
	// error; anything else at it is NotAFile.
	Installed(ctx context.Context, path string) (installed Installed, there bool, err error)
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

// value: how much an archive may hold: in all, in one entry, and in entries.
type Bounds struct {
	Most     int64
	MostEach int64
	Entries  int
}

// invariant: the one door the files of a computer are read and written through, below one folder, its root. The root
// is the folder that was opened, held open and never reached by its path again: a root moved, replaced or swapped for
// a link since is still that folder, so nothing read or written ever leaves it.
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
	// invariant: the names right under a folder, sorted, with `.` the root; every folder on its way and the folder
	// itself are opened with no link followed, and only by the name it has: a name that differs from it in case
	// reaches nothing, and a folder not there, a file or a pipe is said to be no folder.
	List(ctx context.Context, folder string) ([]string, error)
	// invariant: the folder is made with every folder on its way that is not there, each made or opened with no link
	// followed and closed to others; a folder there already is kept as it is, and a file on the way is refused.
	Make(ctx context.Context, folder string) error
	// invariant: as Make, but each folder it makes is closed to everyone but the owner, mode 0700; a folder there
	// already is kept as it is.
	Private(ctx context.Context, folder string) error
	// invariant: the archive lands whole at into, a name nothing holds, or nothing lands: every entry is a plain file
	// or a folder under a clean name, and what is read of it, in all and in each entry, is held to its bounds.
	Unpack(ctx context.Context, archive []byte, into string, bounds Bounds) error
	// invariant: an erase is Discard, so a folder goes by one path under one rule: a folder under it on another disk,
	// or another owner's, refuses it before anything is removed.
	Erase(ctx context.Context, folder string) error
	// invariant: no file is lost. Every file under from is copied to a folder of its own beside to, read back and held
	// to the sum of the bytes read from from, then landed at to in one rename that never replaces anything; until then
	// from is whole, an interruption included. Only then is from removed, each file only while its bytes still sum to
	// what landed: one changed since is kept, and named. A link, a file of a second name, anything that is no plain file
	// or folder, or a folder on another disk under from refuses the move before anything is copied.
	Move(ctx context.Context, from, to string) error
	// invariant: two names of one folder, each a file or a folder and neither a link, trade places in one step, so
	// whoever reads either name sees what was there or what came, never nothing; exchanging them again puts each back.
	Exchange(ctx context.Context, one, other string) error
	// invariant: a name is taken away as a link only when it is a link that holds the target, written as it is said:
	// a file, a folder, or a link to anything else at the name is refused and kept, so what another program put
	// there is never removed, and what a link points to is never touched.
	Unlink(ctx context.Context, name, target string) error
	// invariant: a folder is removed whole, or nothing of it is: it is reached as List reaches it, the owner's in a
	// folder closed to others, and everything under it is the owner's and on its file system, judged before anything
	// goes. It leaves its name in one rename before the first file goes, so a failure after that leaves nothing at its
	// name, never a part of it. A link under it is removed and never followed; nothing outside it is ever removed.
	Discard(ctx context.Context, folder string) error
	// invariant: a name is under one of the folders when the deepest folder of its way that is there, opened one name
	// at a time with no link followed, or any folder above it up to the system's root, is one of them, each known by
	// its device and its number, never by its name; a folder named that is not there, or no folder, is none. Nothing
	// is written to answer.
	Under(ctx context.Context, name string, folders []string) (bool, error)
	// invariant: the device and the number of a folder, reached as List reaches it: with no link followed and only by
	// the name it has; a name that is no folder is said to be none.
	Identity(ctx context.Context, folder string) (Identity, error)
}
