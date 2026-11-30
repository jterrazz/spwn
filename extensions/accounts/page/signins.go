package page

import (
	"encoding/json"
	"fmt"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts/contract"
)

// value: what each state of a sign-in reads on the page: its badge, and the call its row offers, if any.
var states = map[string]struct {
	badge  extension.Badge
	label  string
	call   string
	weight string
	asks   string
}{
	"signed-in":  {extension.Badge{Text: "Signed in", Tone: extension.OK}, "Sign out", contract.SignOut.Name, "plain", extension.AsksYes},
	"expired":    {extension.Badge{Text: "Needs you", Tone: extension.Warn}, "Sign in again", contract.SignIn.Name, "primary", extension.AsksNothing},
	"signed-out": {extension.Badge{Text: "Signed out", Tone: extension.Plain}, "Sign in", contract.SignIn.Name, "plain", extension.AsksNothing},
	"unread":     {extension.Badge{Text: "Not read", Tone: extension.Plain}, "", "", "", ""},
}

// value: what a sign-in's row says where nothing was read: the provider's program is never asked for its scopes or
// for when it signed in, so the page says so rather than a word it was not given.
const unread = "not read"

// value: the mark the core draws every machine with: a machine's record names neither its kind nor whether it runs
// inside another, so its row says neither.
const machine = "machine"

// invariant: the presenter is pure: it folds what `accounts.list` answered into the Sign-ins table of the Accounts
// page, one row per sign-in the machine is offered, in the order they were answered, and a notice above it for each
// sign-in that no longer works. It says who is signed in, where, and whether the sign-in still works: never a scope,
// a moment or anything else the answer did not give.
func SignIns(answer json.RawMessage) (extension.Document, error) {
	var offered contract.SignIns
	if err := json.Unmarshal(answer, &offered); err != nil {
		return extension.Document{}, err
	}
	var blocks []extension.Block
	rows := make([][]extension.Cell, len(offered.SignIns))
	for i, account := range offered.SignIns {
		state, known := states[account.State]
		if !known {
			return extension.Document{}, fmt.Errorf("the sign-in to %s is in the state %q, which no row says", account.Label, account.State)
		}
		var act extension.Cell = extension.Text{Quiet: true, Text: unread}
		if state.call != "" {
			ask := extension.Ask{Call: state.call, Label: state.label, Weight: state.weight, Asks: extension.Asks{Kind: state.asks}, Arguments: map[string]string{"service": account.Provider}, Target: offered.Machine}
			act = extension.Pressed{Action: ask}
			if account.State == "expired" {
				blocks = append(blocks, extension.Notice{
					Title:  offered.Machine + " is signed out of " + account.Label,
					Detail: "Its sign-in no longer works. Sign in again from here: the link and the code come to this window.",
					Tone:   extension.Warn,
					Action: ask,
				})
			}
		}
		rows[i] = []extension.Cell{
			extension.Named{Label: account.Label, Mark: "key"},
			extension.Named{Label: offered.Machine, Mark: machine},
			extension.Text{Quiet: true, Text: unread},
			extension.Text{Quiet: true, Text: unread},
			state.badge,
			act,
		}
	}
	return extension.Document{
		Says: "Who is signed in on each machine",
		Blocks: append(blocks, extension.Table{
			Title:   "Sign-ins",
			Aside:   extension.Text{Quiet: true, Text: fmt.Sprintf("%d on 1 machine", len(rows))},
			Columns: []string{"Service", "Machine", "Scopes", "Signed in", "State", ""},
			None:    "Nothing on this machine is signed in to a service.",
			Rows:    rows,
		}),
	}, nil
}
