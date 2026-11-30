package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: one consent the program asks of the Mac it runs on, as a row of the Permissions page draws it: its name, why
// it is asked, whether a part of the work stops without it, how it stands, while it is not read why, and the label of
// the button that asks for it.
type Permission struct {
	// value: the name the page shows, and the one `permissions ask` takes.
	Name     string `json:"name"`
	Reason   string `json:"reason"`
	Required bool   `json:"required"`
	// value: the place of System Settings where it is given, in the words the settings show.
	Place string `json:"place"`
	// value: `granted`, `missing`, `not-asked` or `not-read`, and never another word.
	State  string `json:"state"`
	Unread string `json:"unread,omitempty"`
	// value: `Ask` while macOS never asked, `Open System Settings` otherwise, and none once granted.
	Ask string `json:"ask,omitempty"`
}

// value: the permissions of this Mac, in the order the Permissions page draws them.
type Permissions struct {
	Permissions []Permission `json:"permissions"`
}

// value: a permission that was asked for: the place of the settings that is now open, where its owner gives it.
type Asked struct {
	Permission string `json:"permission"`
	Says       string `json:"says"`
}

type NoInput struct{}

type PermissionInput struct {
	Permission string `json:"permission" call:"argument" help:"the permission, by the name permissions list gives it"`
}

var List = call.Declaration[NoInput, Permissions]{
	Name:    "permissions.list",
	Summary: "List the permissions the program asks of this Mac: why each, whether it is required, how it stands.",
	Example: "permissions list",
}

var Ask = call.Declaration[PermissionInput, Asked]{
	Name:    "permissions.ask",
	Summary: "Ask this Mac for a permission: open the place of System Settings where its owner gives it.",
	Example: `permissions ask "Local Network"`,
	Errors:  []failure.Mode{NoPermission, AlreadyGranted, NotOpened},
}

var (
	NoPermission = failure.Mode{
		Code:   "permissions.no-permission",
		Type:   failure.NotFound,
		When:   "the program asks this Mac for no permission of that name",
		Repair: "run `permissions list` to read the names",
	}
	AlreadyGranted = failure.Mode{
		Code:   "permissions.already-granted",
		Type:   failure.Refused,
		When:   "this Mac gives the permission already",
		Repair: "nothing to do: `permissions list` shows it granted",
	}
	NotOpened = failure.Mode{
		Code:   "permissions.not-opened",
		Type:   failure.Failed,
		When:   "System Settings did not open on the place where the permission is given",
		Repair: "open System Settings yourself, on the place `permissions list` names, and give it there",
	}
)
