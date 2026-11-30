package agent

import (
	"context"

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
