package uses

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"

	"spwn.sh/core/engine/engine/contract"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the most bytes one choice is read at, as the command line reads it, and the most the file of renames is.
const (
	mostChoice  = 1 << 12
	mostRenames = 1 << 16
)

// value: the choices every terminal keeps with `use`, below the home in the folder of Spwn's state, reached through
// the door of the home, which follows no link.
type Folder struct {
	Home  func() (string, system.Files, error)
	State string
}

// invariant: a rename rewrites every choice that names the machine, as the one a terminal uses or the one it used
// before, to the new name, each file as it was seen, so a choice the command line writes meanwhile is never lost. A
// choice that cannot be rewritten leaves the rename in the file of renames, beside the choices, so the next command of
// that terminal follows it and says so. Every rename carries the file on, missed or not: a name it keeps as new is
// carried to the newest, and a name renamed to is taken out of it as old, since a machine holds it now. A folder with
// no choice in it is left as it is.
func (f Folder) Follow(ctx context.Context, from, to string) error {
	home, files, err := f.Home()
	if err != nil {
		return err
	}
	relative, err := filepath.Rel(home, f.State)
	if err != nil || relative == "." || relative == ".." || strings.HasPrefix(relative, "../") || filepath.IsAbs(relative) {
		return errors.New("the folder of the state is not below the home")
	}
	kept := filepath.Join(relative, contract.UseFolder)
	names, err := files.List(ctx, kept)
	if absent(err) {
		return nil
	}
	if err != nil {
		return err
	}
	var missed error
	for _, name := range names {
		if name != contract.Renames {
			missed = errors.Join(missed, rewritten(ctx, files, filepath.Join(kept, name), from, to))
		}
	}
	return errors.Join(missed, trailed(ctx, files, filepath.Join(kept, contract.Renames), from, to, missed != nil))
}

func rewritten(ctx context.Context, files system.Files, name, from, to string) error {
	read, err := files.Read(ctx, name, mostChoice)
	if absent(err) {
		return nil
	}
	if err != nil {
		return err
	}
	var choice contract.Choice
	if json.Unmarshal(read.Bytes, &choice) != nil || choice.Machine != from && choice.Before != from {
		return nil
	}
	if choice.Machine == from {
		choice.Machine = to
	}
	if choice.Before == from {
		choice.Before = to
	}
	document, err := json.Marshal(choice)
	if err != nil {
		return err
	}
	return files.Write(ctx, name, append(document, '\n'), 0o600, read.Seen)
}

func trailed(ctx context.Context, files system.Files, name, from, to string, missed bool) error {
	renames := map[string]string{}
	read, err := files.Read(ctx, name, mostRenames)
	switch {
	case absent(err) && !missed:
		return nil
	case absent(err):
		read = system.Read{}
	case err != nil:
		return err
	case json.Unmarshal(read.Bytes, &renames) != nil:
		renames = map[string]string{}
	}
	if renames == nil {
		renames = map[string]string{}
	}
	for old, now := range renames {
		if now == from {
			renames[old] = to
		}
	}
	if missed {
		renames[from] = to
	}
	delete(renames, to)
	document, err := json.Marshal(renames)
	if err != nil {
		return err
	}
	return files.Write(ctx, name, append(document, '\n'), 0o600, read.Seen)
}

func absent(err error) bool {
	var refused *failure.Error
	return errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code)
}
