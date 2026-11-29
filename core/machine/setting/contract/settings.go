package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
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

type Cleared struct {
	Machine string `json:"machine"`
	Name    string `json:"name"`
	Effect  string `json:"effect"`
}

type SetInput struct {
	Name  string `json:"name" call:"argument" help:"the setting"`
	Value string `json:"value" call:"argument" help:"the value it takes"`
}

type NameInput struct {
	Name string `json:"name" call:"argument" help:"the setting"`
}

var Set = call.Declaration[SetInput, Applied]{
	Name:    "setting.set",
	Summary: "Set a setting on a machine, and say what it did.",
	Example: "setting set dev timezone utc",
	Errors:  []failure.Mode{UnknownSetting, BadValue, NotApplied, StoreFailed},
}

var Get = call.Declaration[NameInput, Setting]{
	Name:    "setting.get",
	Summary: "Read the value a setting has on a machine.",
	Example: "setting get dev timezone",
	Errors:  []failure.Mode{UnknownSetting, NotSet, StoreFailed},
}

var Unset = call.Declaration[NameInput, Cleared]{
	Name:    "setting.unset",
	Summary: "Take a setting back from a machine, and say what was undone.",
	Example: "setting unset dev timezone",
	Errors:  []failure.Mode{UnknownSetting, NotSet, NotApplied, StoreFailed},
}
