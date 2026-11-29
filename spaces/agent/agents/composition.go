package agents

import (
	"spwn.sh/core/call"
	"spwn.sh/spaces/agent/agents/contract"
	"spwn.sh/spaces/agent/agents/internal/application"
)

func Compose(peers *call.Router) []call.Handler {
	agents := application.Agents{Peers: peers}
	return []call.Handler{
		call.Bind(contract.Place, agents.Place),
	}
}
