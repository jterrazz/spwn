package contract

import "context"

// value: a file of a project's folder as it was read: its bytes, whether it was there, and what a write is held
// against.
type Held struct {
	Bytes []byte
	There bool
	Sum   string
}

// value: the folder of one project as the board reaches it, through the one door to the files of the computer, which
// whoever composes the board opens and hands it: the board keeps no file of its own.
type Folder interface {
	// invariant: a name nothing is at is read as not there; a file past most bytes, of a second name, or reached
	// through a link is refused.
	Read(ctx context.Context, name string, most int) (Held, error)
	// invariant: the file is replaced whole when what is there is what was held, or left as it was; a new one takes
	// mode.
	Write(ctx context.Context, name string, data []byte, mode uint32, held Held) error
	// invariant: the folder is made with every folder on its way, none through a link.
	Make(ctx context.Context, folder string) error
}

// value: how the folder of a project is opened, by its path, for one call; there is false for a folder that is not.
type Opens func(project string) (folder Folder, there bool, err error)
