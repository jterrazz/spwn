package app

import (
	"context"
	"errors"

	"spwn.sh/core/engine/system"
	files "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	board "spwn.sh/primitives/board/contract"
)

// value: the folder of a project as the board reaches it, opened through the one door to the files of this computer
// for one call: held by what it is, never through a link and never to a file of a second name.
func boardFolder(project string) (board.Folder, bool, error) {
	opened, err := system.Folder(project)
	switch {
	case is(err, files.NoFolder):
		return nil, false, nil
	case err != nil:
		return nil, false, err
	}
	return doored{files: opened}, true, nil
}

type doored struct {
	files files.Files
}

func (d doored) Read(ctx context.Context, name string, most int) (board.Held, error) {
	read, err := d.files.Read(ctx, name, most)
	switch {
	case is(err, files.NoFile):
		return board.Held{}, nil
	case err != nil:
		return board.Held{}, err
	}
	return board.Held{Bytes: read.Bytes, There: read.Seen.There, Sum: read.Seen.Sum}, nil
}

func (d doored) Write(ctx context.Context, name string, data []byte, mode uint32, held board.Held) error {
	return d.files.Write(ctx, name, data, files.Permissions(mode), files.Seen{There: held.There, Sum: held.Sum})
}

func (d doored) Make(ctx context.Context, folder string) error {
	return d.files.Make(ctx, folder)
}

func is(err error, mode failure.Mode) bool {
	var failed *failure.Error
	return errors.As(err, &failed) && failed.Mode.Code == mode.Code
}
