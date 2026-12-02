package uses

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"

	life "spwn.sh/core/engine/engine/contract"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
)

// value: the folder of the program's state the choices are kept in, one file per terminal named by it; the most bytes
// one is read at, and the most the file of renames beside them is read at.
const (
	folder      = life.UseFolder
	most        = 1 << 12
	mostRenames = 1 << 16
)

// value: the choice of each terminal, kept below the home in the folder `use` of the program's state, as the
// released program kept it, through the door opened on the home at each read and write; the making of the folder
// of the state as the engine makes it, before anything is kept there; and whether the terminal a name was kept for
// is gone, so its choice goes with it.
type Folder struct {
	Home, State string
	Open        func(root string) (system.Files, error)
	Placed      func(state, below string) error
	Gone        func(terminal string) bool
}

// invariant: a terminal that chose nothing, or whose file is not one choice, reads as no choice; a file of the
// folder is reached by the name of its terminal alone, never outside the folder.
func (f Folder) Read(ctx context.Context, terminal string) (life.Choice, bool, error) {
	files, name, err := f.opened(terminal)
	if err != nil {
		return life.Choice{}, false, err
	}
	read, err := files.Read(ctx, name, most)
	if absent(err) {
		return life.Choice{}, false, nil
	}
	if err != nil {
		return life.Choice{}, false, life.Unkept.Because(name, err)
	}
	var choice life.Choice
	if json.Unmarshal(read.Bytes, &choice) != nil {
		return life.Choice{}, false, nil
	}
	return choice, true, nil
}

// invariant: a machine is renamed when the file of renames, which the engine writes beside the choices, keeps a new
// name for it; a file absent or that is not one map of names keeps none.
func (f Folder) Renamed(ctx context.Context, machine string) (string, bool, error) {
	files, name, err := f.opened(life.Renames)
	if err != nil {
		return "", false, err
	}
	read, err := files.Read(ctx, name, mostRenames)
	if absent(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, life.Unkept.Because(name, err)
	}
	var renames map[string]string
	if json.Unmarshal(read.Bytes, &renames) != nil {
		return "", false, nil
	}
	now, renamed := renames[machine]
	return now, renamed && now != "", nil
}

// invariant: the folder of the state is made as the engine makes it, so an engine that opens after finds its own,
// with the folder `use` in it, closed to others, then held by the door, which follows no link to it; the file is
// replaced whole at 0600, or taken away when the choice is none, This Mac with nothing before. The file of every
// other terminal whose session is gone is taken away after.
func (f Folder) Write(ctx context.Context, terminal string, choice life.Choice) error {
	files, name, err := f.opened(terminal)
	if err != nil {
		return err
	}
	read, err := files.Read(ctx, name, most)
	switch {
	case absent(err):
		read = system.Read{}
	case err != nil:
		return life.Unkept.Because(name, err)
	}
	if choice.Machine == "" && choice.Before == "" {
		if !read.Seen.There {
			return f.pruned(ctx, files, filepath.Dir(name), terminal)
		}
		if err := files.Remove(ctx, name, read.Seen); err != nil {
			return life.Unkept.Because(name, err)
		}
		return f.pruned(ctx, files, filepath.Dir(name), terminal)
	}
	document, err := json.Marshal(choice)
	if err != nil {
		return life.Unkept.Because(name, err)
	}
	if err := f.Placed(f.State, folder); err != nil {
		return life.Unkept.Because(f.State, err)
	}
	if err := files.Make(ctx, filepath.Dir(name)); err != nil {
		return life.Unkept.Because(name, err)
	}
	if err := files.Write(ctx, name, append(document, '\n'), 0o600, read.Seen); err != nil {
		return life.Unkept.Because(name, err)
	}
	return f.pruned(ctx, files, filepath.Dir(name), terminal)
}

// invariant: the file of a terminal whose session is gone is taken away, as it was seen; one taken away meanwhile is
// no failure, and the terminal that writes is never judged gone.
func (f Folder) pruned(ctx context.Context, files system.Files, kept, terminal string) error {
	if f.Gone == nil {
		return nil
	}
	names, err := files.List(ctx, kept)
	if absent(err) {
		return nil
	}
	if err != nil {
		return life.Unkept.Because(kept, err)
	}
	for _, other := range names {
		if other == terminal || !f.Gone(other) {
			continue
		}
		name := filepath.Join(kept, other)
		read, err := files.Read(ctx, name, most)
		if absent(err) {
			continue
		}
		if err != nil {
			return life.Unkept.Because(name, err)
		}
		if err := files.Remove(ctx, name, read.Seen); err != nil && !absent(err) {
			return life.Unkept.Because(name, err)
		}
	}
	return nil
}

// value: the door on the home and the name of the terminal's file below it; a folder of state that is not below a
// home written clean has nowhere to keep a choice.
func (f Folder) opened(terminal string) (system.Files, string, error) {
	relative, err := filepath.Rel(f.Home, f.State)
	if f.Home == "" || !filepath.IsAbs(f.Home) || err != nil || relative == "." || relative == ".." || strings.HasPrefix(relative, "../") || filepath.IsAbs(relative) {
		return nil, "", life.Unkept.Of(f.State)
	}
	files, err := f.Open(f.Home)
	if err != nil {
		return nil, "", life.Unkept.Because(f.Home, err)
	}
	return files, filepath.Join(relative, folder, terminal), nil
}

func absent(err error) bool {
	var refused *failure.Error
	return errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code)
}
