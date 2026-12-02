package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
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
	Name:    "settings.set",
	Summary: "Set a setting on a machine, and say what it did.",
	Example: "settings set dev timezone utc",
	Errors:  []failure.Mode{UnknownSetting, BadValue, NotApplied, NotHere, NoHome, OwnersBlock, DeletedBlock, Damaged, StoreFailed},
	Far:     true,
	Acts:    true,
}

var Get = call.Declaration[NameInput, Setting]{
	Name:    "settings.show",
	Summary: "Read the value a setting has on a machine.",
	Example: "settings show dev timezone",
	Errors:  []failure.Mode{UnknownSetting, NotSet, StoreFailed},
	Far:     true,
}

var Unset = call.Declaration[NameInput, Cleared]{
	Name:    "settings.unset",
	Summary: "Take a setting back from a machine, and say what was undone.",
	Example: "settings unset timezone --on dev --yes",
	Errors:  []failure.Mode{UnknownSetting, NotSet, NotApplied, NotHere, NoHome, Damaged, StoreFailed},
	Confirm: func(in NameInput) confirmation.Action {
		return confirmation.Action{Consequence: "the setting " + in.Name + " on the machine, taken back as far as it is still exactly Spwn's"}
	},
	Far:  true,
	Acts: true,
}
