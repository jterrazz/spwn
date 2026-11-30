package page

import (
	"encoding/json"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts/contract"
)

// invariant: the presenter is pure: it folds what `accounts.list` answered into the document of the page, one row
// per sign-in the machine is offered, in the order they were answered, each state in the word the answer gave.
func SignIns(answer json.RawMessage) (extension.Document, error) {
	var offered contract.SignIns
	if err := json.Unmarshal(answer, &offered); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(offered.SignIns))
	for i, account := range offered.SignIns {
		rows[i] = []extension.Cell{
			extension.Named{Label: account.Label, Mark: "account"},
			extension.Text{Text: account.State},
			extension.Text{Text: account.Who, Quiet: true},
		}
	}
	return extension.Document{
		Says: "The services a machine is signed in to.",
		Blocks: []extension.Block{
			extension.Table{Title: "Sign-ins", None: "No sign-in is offered to this machine.", Columns: []string{"Service", "State", "Who"}, Rows: rows},
		},
	}, nil
}
