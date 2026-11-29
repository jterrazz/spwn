package agent

import (
	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/agent/agent/internal/application"
	"spwn.sh/core/kernel/call"
)

func Compose(peers *call.Router) []call.Handler {
	agents := application.Agents{Peers: peers}
	return []call.Handler{
		call.Bind(contract.Place, agents.Place),
	}
}
