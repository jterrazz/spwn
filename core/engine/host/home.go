package host

import (
	"context"
	"errors"
	"path"
	"path/filepath"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/failure"
)

var (
	Homeless = failure.Mode{
		Code:   "extension.no-home",
		Type:   failure.Refused,
		When:   "the files of a home are reached on This Mac alone, and this machine's by its commands",
		Repair: "run it for This Mac, or reach the machine's files by a command run there",
	}
	Claimed = failure.Mode{
		Code:   "extension.claimed",
		Type:   failure.Refused,
		When:   "the place lies in a folder another program keeps in the home, so nothing there changed",
		Repair: "set the tool to keep its files in a folder of its own, then run it again",
	}
)

// value: the home of This Mac as the engine holds it, the one owner of its files: what an extension with the grant
// `host-files` is handed, and the plain files an extension with the grant `home-files` reads and removes by name.
type Held interface {
	extension.Home
	// invariant: the bytes of a plain file below the home, up to 1 MiB, through the one door; a file not there, a link
	// on its way and a file of a second name are errors.
	File(ctx context.Context, at string) ([]byte, error)
	// invariant: a plain file below the home is read, then removed as it was read, so one that changed between is kept;
	// one in a folder another program keeps in the home is refused as `Claimed`, and nothing goes.
	Remove(ctx context.Context, at string) error
	// invariant: a folder below the home is made as the owner's alone, mode 0700, with every folder on its way that is
	// not there; one in a folder another program keeps in the home is refused as `Claimed`, and nothing is made.
	Private(ctx context.Context, folder string) error
}

// value: the home of This Mac: the files of the one door, opened on that home, and the whole path the machine's
// programs know it by.
func Home(root string, files system.Files) Held {
	return home{root: root, files: files}
}

type home struct {
	root  string
	files system.Files
}

// invariant: a path is below the home when it is whole and clean and the home is a folder on its way; what is below is
// read as the home's programs wrote it, so a link on the way is still refused by the door that is handed it. A path
// below the home that lies in another program's folder is refused as `Claimed`, by the rule of `claimed`.
func (h home) Within(ctx context.Context, at string) (string, bool, error) {
	if !filepath.IsAbs(at) || filepath.Clean(at) != at {
		return "", false, nil
	}
	below, found := strings.CutPrefix(at, strings.TrimSuffix(h.root, "/")+"/")
	if !found || below == "" {
		return "", false, nil
	}
	if err := h.claimed(ctx, below); err != nil {
		return "", false, err
	}
	return below, true, nil
}

// invariant: the home never changes a folder another program keeps in it. A folder beside the program's own leaf in
// the root of state names a program, and that program's folder of the same name in each root the system gives is its
// own; a name is refused as `Claimed` when the door says the deepest folder of its way that is there, or one above
// it, is one of those folders, each known by its device and its number, so neither a link nor another spelling of a
// name reaches one. A root of state the door cannot list, a link the first, refuses every name.
func (h home) claimed(ctx context.Context, name string) error {
	names, err := h.files.List(ctx, configuration.Roots[0])
	var known *failure.Error
	switch {
	case errors.As(err, &known) && known.Mode.Code == system.NoFolder.Code:
		return nil
	case err != nil:
		return Claimed.Because(name, err)
	}
	var others []string
	for _, other := range names {
		if other == configuration.Leaf {
			continue
		}
		for _, root := range configuration.Roots {
			others = append(others, path.Join(root, other))
		}
	}
	under, err := h.files.Under(ctx, name, others)
	switch {
	case err != nil:
		return Claimed.Because(name, err)
	case under:
		return Claimed.Of(name)
	}
	return nil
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

// value: the most bytes a plain file of a folder of the home is read with.
const plain = 1 << 20

func (h home) File(ctx context.Context, at string) ([]byte, error) {
	read, err := h.files.Read(ctx, at, plain)
	if err != nil {
		return nil, err
	}
	return read.Bytes, nil
}

func (h home) Remove(ctx context.Context, at string) error {
	if err := h.claimed(ctx, at); err != nil {
		return err
	}
	read, err := h.files.Read(ctx, at, plain)
	if err != nil {
		return err
	}
	return h.files.Remove(ctx, at, read.Seen)
}

func (h home) Make(ctx context.Context, folder string) error {
	if err := h.claimed(ctx, folder); err != nil {
		return err
	}
	return h.files.Make(ctx, folder)
}

func (h home) Private(ctx context.Context, folder string) error {
	if err := h.claimed(ctx, folder); err != nil {
		return err
	}
	return h.files.Private(ctx, folder)
}

func (h home) Erase(ctx context.Context, folder string) error {
	if err := h.claimed(ctx, folder); err != nil {
		return err
	}
	return h.files.Erase(ctx, folder)
}

func (h home) Move(ctx context.Context, from, to string) error {
	for _, name := range []string{from, to} {
		if err := h.claimed(ctx, name); err != nil {
			return err
		}
	}
	return h.files.Move(ctx, from, to)
}
