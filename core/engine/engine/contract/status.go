package contract

import "spwn.sh/core/kernel/call"

// value: the engine as it answers while the program is open: its process, since when it runs, and the socket the
// other faces ask it through.
type Status struct {
	Open   bool   `json:"open"`
	PID    int    `json:"pid"`
	Since  string `json:"since"`
	Socket string `json:"socket"`
}

var StatusOf = call.Declaration[NoInput, Status]{
	Name:    "engine.status",
	Summary: "Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.",
	Example: "status",
}
