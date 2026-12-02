package contract

import "spwn.sh/core/extension"

type Account struct {
	Provider string `json:"provider"`
	Label    string `json:"label"`
	State    string `json:"state"`
	Who      string `json:"who"`
}

type SignIns struct {
	Machine string    `json:"machine"`
	SignIns []Account `json:"signins"`
}

// value: a sign-in that has started: what the provider printed, which is the code it asks to be pasted when it asks
// for one.
type Started struct {
	Machine  string `json:"machine"`
	Provider string `json:"provider"`
	Code     string `json:"code"`
}

type SignedOut struct {
	Machine  string `json:"machine"`
	Provider string `json:"provider"`
}

type NoInput struct{}

type ServiceInput struct {
	Service string `json:"service" call:"argument" help:"the service, as accounts list names it"`
}

var List = extension.Declaration[NoInput, SignIns]{
	Name:    "accounts.list",
	Summary: "List the sign-ins a machine is offered, and who is signed in to each.",
	Example: "accounts list dev",
	Errors:  []extension.Mode{MachineFailed},
}

var SignIn = extension.Declaration[ServiceInput, Started]{
	Name:    "accounts.sign-in",
	Summary: "Start a sign-in on a machine, and answer the code its provider asks to be pasted.",
	Example: "accounts sign-in dev gh",
	Errors:  []extension.Mode{NoProvider, AlreadySignedIn, MachineFailed},
}

var SignOut = extension.Declaration[ServiceInput, SignedOut]{
	Name:    "accounts.sign-out",
	Summary: "Sign a machine out of a provider.",
	Example: "accounts sign-out gh --on dev --yes",
	Errors:  []extension.Mode{NoProvider, NotSignedIn, MachineFailed},
	Confirm: func(in ServiceInput) extension.Action {
		return extension.Action{Consequence: "the sign-in to " + in.Service + " on the machine, until it is signed in again"}
	},
}

var (
	NoProvider = extension.Mode{
		Code:   "accounts.no-provider",
		Type:   extension.NotFound,
		When:   "no entry of the store offers a sign-in under that name",
		Repair: "run `accounts list <machine>` to read the names, or add `store/sign-in/<name>/entry.yaml`",
	}
	AlreadySignedIn = extension.Mode{
		Code:   "accounts.already-signed-in",
		Type:   extension.Refused,
		When:   "the machine is signed in to this provider already",
		Repair: "nothing to do, or sign out first with `accounts sign-out`",
	}
	NotSignedIn = extension.Mode{
		Code:   "accounts.not-signed-in",
		Type:   extension.Refused,
		When:   "nobody is signed in to this provider on the machine",
		Repair: "nothing to do: `accounts list <machine>` shows it signed out",
	}
	MachineFailed = extension.Mode{
		Code:   "accounts.machine-failed",
		Type:   extension.Failed,
		When:   "the provider's program did not answer on the machine as its entry says it does",
		Repair: "check that the machine is running and holds the program, then run it again",
	}
)
