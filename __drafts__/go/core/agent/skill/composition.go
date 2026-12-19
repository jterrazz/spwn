package skill

import (
	"context"

	"spwn.sh/core/agent/skill/contract"
	"spwn.sh/core/agent/skill/internal/application"
	"spwn.sh/core/agent/skill/internal/infrastructure/manifest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: whose the files of the folder are, which the program asks the project brick: the name of the project the
// folder is, or empty outside one, where they are the owner's own Library's.
type Whose func(ctx context.Context) (project string, err error)

// value: the calls of the skills kept in the folder, an absolute path, each file read and written through the door
// open hands for a folder, and whose they are.
func Compose(folder string, open func(root string) (system.Files, error), whose Whose) []call.Handler {
	skills := application.Skills{Project: folder, Open: open, Manifests: manifest.YAML{}, Whose: whose}
	return []call.Handler{
		call.Bind(contract.List, skills.List),
		call.Bind(contract.Show, skills.Show),
		call.Bind(contract.Create, skills.Create),
		call.Bind(contract.Delete, skills.Delete),
	}
}
