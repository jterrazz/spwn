package contract

import "spwn.sh/core/kernel/call"

// value: the section of the configuration the engine declares for itself: how the Machine core runs.
type Settled struct {
	Hypervisor string `json:"hypervisor" default:"tart" help:"the program that runs the machines, a name of the PATH or a path"`
	Socket     string `json:"socket" help:"the socket the engine answers on; empty, engine.sock in the folder of the program's state"`
}

// value: one key as anything outside the program may read it: a secret says that it is set, never what it is.
type Key struct {
	Name     string `json:"name"`
	Kind     string `json:"kind"`
	Value    string `json:"value"`
	Variable string `json:"variable"`
	Secret   bool   `json:"secret"`
	Summary  string `json:"summary"`
}

type Section struct {
	Name    string `json:"name"`
	Summary string `json:"summary"`
	Keys    []Key  `json:"keys"`
}

// value: the configuration the program resolved when it started: what a host shows, since a host reads no
// environment and no file of its own.
type Configuration struct {
	Sections []Section `json:"sections"`
}

var ConfigurationOf = call.Declaration[NoInput, Configuration]{
	Name:    "configuration.show",
	Summary: "Read how the program runs: every key each unit declares, its value, and the variable that sets it.",
	Example: "configuration show",
}
