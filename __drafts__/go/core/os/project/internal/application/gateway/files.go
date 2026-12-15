package gateway

import (
	"context"

	"spwn.sh/core/os/project/internal/domain"
)

// value: a file as it was read: its bytes, and what was seen of it, which a write and a removal hold against what is
// there when they act.
type Read struct {
	Bytes []byte
	Held  domain.Held
}

// value: the files of the folder Spwn runs in, read and written below it alone. A name that is not there is read as
// not there; one the folder does not give is refused as `projects.unreadable`, with the door's reason.
type Files interface {
	Read(ctx context.Context, name string) (Read, error)
	// invariant: the file of a project's folder, `.` for the folder itself, as it declares the project; found is false
	// when the folder holds no such file.
	Declared(ctx context.Context, folder string) (declared domain.Declared, found bool, err error)
	List(ctx context.Context, folder string) (names []string, there bool, err error)
	Make(ctx context.Context, folder string) error
	Write(ctx context.Context, name string, data []byte, held domain.Held) error
	Remove(ctx context.Context, name string, held domain.Held) error
}
