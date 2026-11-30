package team

import (
	"spwn.sh/core/agent/team/contract"
	"spwn.sh/core/agent/team/internal/application"
	"spwn.sh/core/agent/team/internal/infrastructure/manifest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: the calls of the teams of the project at the folder project, an absolute path, each file read through the
// door open hands for a folder; who belongs to a team is asked of peers, through `agents.list`.
func Compose(peers *call.Router, project string, open func(root string) (system.Files, error)) []call.Handler {
	teams := application.Teams{Project: project, Open: open, Manifests: manifest.YAML{}, Peers: peers}
	return []call.Handler{
		call.Bind(contract.List, teams.List),
		call.Bind(contract.Show, teams.Show),
	}
}
