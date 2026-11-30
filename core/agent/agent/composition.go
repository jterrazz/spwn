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

// value: the calls of the agents of the project at the folder project, an absolute path, whose files are read and
// written through the door open hands for a folder; an agent made from another is read through the Library; and the
// calls of the bricks this one may ask.
func Compose(peers *call.Router, project string, open func(root string) (system.Files, error), library Library) []call.Handler {
	agents := application.Agents{Peers: peers}
	minds := application.Minds{Project: project, Open: open, Manifests: manifest.YAML{}, Library: library}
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
