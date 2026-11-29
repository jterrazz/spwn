package contract

import (
	"spwn.sh/core/call"
	"spwn.sh/core/failure"
)

type Setting struct {
	Machine string `json:"machine"`
	Name    string `json:"name"`
	Value   string `json:"value"`
}

type Applied struct {
	Machine string `json:"machine"`
	Name    string `json:"name"`
	Value   string `json:"value"`
	Effect  string `json:"effect"`
}

type SetInput struct {
	Machine string `json:"machine" call:"argument" help:"the machine"`
	Name    string `json:"name" call:"argument" help:"the setting"`
	Value   string `json:"value" call:"argument" help:"the value it takes"`
}

type GetInput struct {
	Machine string `json:"machine" call:"argument" help:"the machine"`
	Name    string `json:"name" call:"argument" help:"the setting"`
}

var Set = call.Declaration[SetInput, Applied]{
	Name:    "settings.set",
	Summary: "Set a setting on a machine, and say what it did.",
	Example: "settings set dev timezone utc",
	Errors:  []failure.Mode{NoMachine, UnknownSetting, BadValue, FleetFailed, StoreFailed},
}

var Get = call.Declaration[GetInput, Setting]{
	Name:    "settings.get",
	Summary: "Read the value a setting has on a machine.",
	Example: "settings get dev timezone",
	Errors:  []failure.Mode{NoMachine, UnknownSetting, NotSet, FleetFailed, StoreFailed},
}
