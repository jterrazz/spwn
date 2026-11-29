package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: one consent the system of a machine gives the program: its name, why the program asks for it, whether the
// program cannot do without it, and whether it is given.
type Permission struct {
	Name     string `json:"name"`
	Reason   string `json:"reason"`
	Required bool   `json:"required"`
	Granted  bool   `json:"granted"`
}

// value: the permissions of one machine, in the order the program asks for them; none on a system that asks for no
// consent.
type Permissions struct {
	Machine     string       `json:"machine"`
	Permissions []Permission `json:"permissions"`
}

// value: a permission that was asked for: the place of the machine that is now open, where its owner gives it.
type Asked struct {
	Machine    string `json:"machine"`
	Permission string `json:"permission"`
	Says       string `json:"says"`
}

type NoInput struct{}

type PermissionInput struct {
	Permission string `json:"permission" call:"argument" help:"the permission, by its name"`
}

var List = call.Declaration[NoInput, Permissions]{
	Name:    "permissions.list",
	Summary: "List the permissions the program asks of a machine: why each, whether it is required, whether it is given.",
	Example: "permissions list dev",
	Errors:  []failure.Mode{MachineFailed},
}

var Ask = call.Declaration[PermissionInput, Asked]{
	Name:    "permissions.ask",
	Summary: "Ask a machine for a permission: open the place where its owner gives it.",
	Example: "permissions ask dev accessibility",
	Errors:  []failure.Mode{NoPermission, AlreadyGranted, MachineFailed},
}

var (
	NoPermission = failure.Mode{
		Code:   "permissions.no-permission",
		Type:   failure.NotFound,
		When:   "the program asks this machine for no permission of that name",
		Repair: "run `permissions list <machine>` to read the names",
	}
	AlreadyGranted = failure.Mode{
		Code:   "permissions.already-granted",
		Type:   failure.Refused,
		When:   "the machine gives this permission already",
		Repair: "nothing to do: `permissions list <machine>` shows it given",
	}
	MachineFailed = failure.Mode{
		Code:   "permissions.machine-failed",
		Type:   failure.Failed,
		When:   "the machine did not answer whether a permission is given, or did not open the place to give it",
		Repair: "check that the machine is running, then run it again",
	}
)
