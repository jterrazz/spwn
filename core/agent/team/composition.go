package team

import (
	"context"

	"spwn.sh/core/agent/team/contract"
	"spwn.sh/core/agent/team/internal/application"
	"spwn.sh/core/agent/team/internal/infrastructure/manifest"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// value: whose the files of the folder are, which the program asks the project brick: the name of the project the
// folder is, or empty outside one, where they are the owner's own Library's.
type Whose func(ctx context.Context) (project string, err error)

// value: the calls of the teams kept in the folder, an absolute path, each file read through the door open hands for
// a folder; who belongs to a team is asked of peers, through `agents.list`; and whose they are.
func Compose(peers *call.Router, folder string, open func(root string) (system.Files, error), whose Whose) []call.Handler {
	teams := application.Teams{Project: folder, Open: open, Manifests: manifest.YAML{}, Peers: peers, Whose: whose}
	return []call.Handler{
		call.Bind(contract.List, teams.List),
		call.Bind(contract.Show, teams.Show),
	}
}
