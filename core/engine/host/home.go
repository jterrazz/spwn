package host

import (
	"context"
	"errors"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
)

var Homeless = failure.Mode{
	Code:   "extension.no-home",
	Type:   failure.Refused,
	When:   "the files of a home are reached on This Mac alone, and this machine's by its commands",
	Repair: "run it for This Mac, or reach the machine's files by a command run there",
}

// value: the home of This Mac as an extension is handed it: the files of the one door, opened on that home.
func Home(files system.Files) extension.Home {
	return home{files: files}
}

type home struct {
	files system.Files
}

// invariant: a folder is there when the door lists it; a name it says is no folder is none, and every other answer,
// a link the first, is an error.
func (h home) Holds(ctx context.Context, folder string) (bool, error) {
	_, err := h.files.List(ctx, folder)
	var known *failure.Error
	switch {
	case err == nil:
		return true, nil
	case errors.As(err, &known) && known.Mode.Code == system.NoFolder.Code:
		return false, nil
	}
	return false, err
}

func (h home) Make(ctx context.Context, folder string) error {
	return h.files.Make(ctx, folder)
}

func (h home) Erase(ctx context.Context, folder string) error {
	return h.files.Erase(ctx, folder)
}

func (h home) Move(ctx context.Context, from, to string) error {
	return h.files.Move(ctx, from, to)
}
