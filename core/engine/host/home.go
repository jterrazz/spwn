package host

import (
	"context"
	"errors"
	"path/filepath"
	"strings"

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

// value: the home of This Mac as an extension is handed it: the files of the one door, opened on that home, and the
// whole path the machine's programs know it by.
func Home(root string, files system.Files) extension.Home {
	return home{root: root, files: files}
}

type home struct {
	root  string
	files system.Files
}

// invariant: a path is below the home when it is whole and clean and the home is a folder on its way; what is below is
// read as the home's programs wrote it, so a link on the way is still refused by the door that is handed it.
func (h home) Within(at string) (string, bool) {
	if !filepath.IsAbs(at) || filepath.Clean(at) != at {
		return "", false
	}
	below, found := strings.CutPrefix(at, strings.TrimSuffix(h.root, "/")+"/")
	return below, found && below != ""
}

// value: the most bytes a file of the home is read with.
const settings = 64 << 10

// invariant: a file is read by the door, held to its bounds; a name the door says is no file, or under no folder, is
// nothing there, and every other answer, a link the first, is an error.
func (h home) Read(ctx context.Context, file string) ([]byte, bool, error) {
	read, err := h.files.Read(ctx, file, settings)
	var known *failure.Error
	switch {
	case err == nil:
		return read.Bytes, true, nil
	case errors.As(err, &known) && (known.Mode.Code == system.NoFile.Code || known.Mode.Code == system.NoFolder.Code):
		return nil, false, nil
	}
	return nil, false, err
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
