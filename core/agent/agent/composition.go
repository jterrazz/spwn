package agent

import (
	"context"
	"path"

	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/agent/internal/application"
	"spwn.sh/core/agent/agent/internal/infrastructure/manifest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: the Library's one read of an entry as a tree, by a Library name, which the program hands: the entry's file
// and every file of the folder beside it, by their paths in its source; not found when its source holds no file of
// that name, or is no source.
type Library func(ctx context.Context, name string) (entry map[string][]byte, found bool, err error)

// value: a project as the agents ask it of the project brick, which the program hands: for an empty name, the one the
// folder is, not found outside one, where the agents are the owner's own Library's; for a name, the project of that
// name, not found when there is none. Its folder is below the folder, `.` for the folder itself.
type Whose func(ctx context.Context, project string) (name, folder string, found bool, err error)

// value: the calls of the agents kept in the folder, an absolute path, whose files are read and written through the
// door open hands for a folder; an agent made from another is read through the Library; whose they are; and the calls
// of the bricks this one may ask.
func Compose(peers *call.Router, folder string, open func(root string) (system.Files, error), library Library, whose Whose) []call.Handler {
	agents := application.Agents{Peers: peers}
	minds := application.Minds{Project: folder, Open: open, Manifests: manifest.YAML{}, Library: library, Whose: whose}
	return []call.Handler{
		call.Bind(contract.Place, agents.Place),
		call.Bind(contract.List, minds.List),
		call.Bind(contract.Show, minds.Show),
		call.Bind(contract.Create, minds.Create),
		call.Bind(contract.Edit, minds.Edit),
		call.Bind(contract.Delete, minds.Delete),
		call.Bind(contract.Fork, minds.Fork),
		call.Bind(contract.Export, minds.Export),
		call.Bind(contract.Import, minds.Import),
	}
}

// value: the agents of the projects below the folder a door is opened on, as the program hands them to a brick that
// renders or makes them and never reads how they are laid out.
type Projects struct {
	minds application.Minds
}

func Kept(files system.Files) Projects {
	return Projects{minds: application.Minds{Project: ".", Open: func(root string) (system.Files, error) { return below{files: files, root: root}, nil }, Manifests: manifest.YAML{}}}
}

// invariant: the agents of the project in a folder below the door's, `.` for the door's own, as `agents list` reads
// them, each with its prompt.
func (p Projects) Agents(ctx context.Context, folder string) (contract.Kept, error) {
	return p.minds.Kept(ctx, folder)
}

// invariant: a new project's starter agent is made by this brick's own create, in the project's folder, blank and in
// the harness named; what it writes is said before, by its paths below the door's folder.
func (p Projects) Start(ctx context.Context, folder, name, harness string) error {
	minds := p.minds
	minds.Project = folder
	_, err := minds.Create(ctx, contract.CreateInput{Name: name, Harness: harness})
	return err
}

func (p Projects) Starting(folder, name string) []string {
	writes := application.Starting(name)
	for i, write := range writes {
		writes[i] = path.Join(folder, write)
	}
	return writes
}

// value: the door to a folder below the one a door is opened on, every name read below it.
type below struct {
	files system.Files
	root  string
}

func (b below) Read(ctx context.Context, name string, most int) (system.Read, error) {
	return b.files.Read(ctx, path.Join(b.root, name), most)
}

func (b below) Write(ctx context.Context, name string, data []byte, mode system.Permissions, seen system.Seen) error {
	return b.files.Write(ctx, path.Join(b.root, name), data, mode, seen)
}

func (b below) Remove(ctx context.Context, name string, seen system.Seen) error {
	return b.files.Remove(ctx, path.Join(b.root, name), seen)
}

func (b below) List(ctx context.Context, folder string) ([]string, error) {
	return b.files.List(ctx, path.Join(b.root, folder))
}

func (b below) Make(ctx context.Context, folder string) error {
	return b.files.Make(ctx, path.Join(b.root, folder))
}

func (b below) Private(ctx context.Context, folder string) error {
	return b.files.Private(ctx, path.Join(b.root, folder))
}

func (b below) Unpack(ctx context.Context, archive []byte, into string, bounds system.Bounds) error {
	return b.files.Unpack(ctx, archive, path.Join(b.root, into), bounds)
}

func (b below) Discard(ctx context.Context, folder string) error {
	return b.files.Discard(ctx, path.Join(b.root, folder))
}

func (b below) Under(ctx context.Context, name string, folders []string) (bool, error) {
	held := make([]string, len(folders))
	for i, folder := range folders {
		held[i] = path.Join(b.root, folder)
	}
	return b.files.Under(ctx, path.Join(b.root, name), held)
}

func (b below) Identity(ctx context.Context, folder string) (system.Identity, error) {
	return b.files.Identity(ctx, path.Join(b.root, folder))
}

func (b below) Erase(ctx context.Context, folder string) error {
	return b.files.Erase(ctx, path.Join(b.root, folder))
}

func (b below) Move(ctx context.Context, from, to string) error {
	return b.files.Move(ctx, path.Join(b.root, from), path.Join(b.root, to))
}

func (b below) Exchange(ctx context.Context, one, other string) error {
	return b.files.Exchange(ctx, path.Join(b.root, one), path.Join(b.root, other))
}

func (b below) Unlink(ctx context.Context, name, target string) error {
	return b.files.Unlink(ctx, path.Join(b.root, name), target)
}
