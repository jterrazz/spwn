package skill

import (
	"spwn.sh/core/agent/skill/contract"
	"spwn.sh/core/agent/skill/internal/application"
	"spwn.sh/core/agent/skill/internal/infrastructure/manifest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: the calls of the skills of the project at the folder project, an absolute path, each file read and written
// through the door open hands for a folder.
func Compose(project string, open func(root string) (system.Files, error)) []call.Handler {
	skills := application.Skills{Project: project, Open: open, Manifests: manifest.YAML{}}
	return []call.Handler{
		call.Bind(contract.List, skills.List),
		call.Bind(contract.Show, skills.Show),
		call.Bind(contract.Create, skills.Create),
		call.Bind(contract.Delete, skills.Delete),
	}
}
