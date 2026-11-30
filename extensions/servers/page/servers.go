package page

import (
	"encoding/json"
	"fmt"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/servers/contract"
)

// value: what each health of a server says, in its tone.
var healths = map[string]extension.Badge{
	contract.Answers:   {Text: "Healthy", Tone: extension.OK},
	contract.Silent:    {Text: "Check silent", Tone: extension.Warn},
	contract.Unset:     {Text: "No check", Tone: extension.Plain},
	contract.Unreached: {Text: "Down", Tone: extension.Bad},
}

// invariant: the presenter is pure: it folds what `servers.list` answered into one table, a server a row in the order
// it answered them, with its health, its check, its uptime and its tries to come back as the answer says them; a
// health no row says is refused, and a disable asks yes.
func Servers(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Servers
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Servers))
	for i, server := range listed.Servers {
		health, known := healths[server.Health]
		if !known {
			return extension.Document{}, fmt.Errorf("the server %s is %q, which no row says", server.Machine, server.Health)
		}
		check := server.Check
		if check == "" {
			check = "none"
		}
		uptime := "not recorded yet"
		if server.Availability != "" {
			uptime = server.Availability + " % over 30 days, " + strconv.Itoa(server.Incidents) + " down"
		}
		restarts := strconv.Itoa(server.Restarts) + " in 10 min"
		if server.Looping {
			restarts += ", a loop"
		}
		rows[i] = []extension.Cell{
			extension.Named{Label: server.Machine, Mark: "server"},
			health,
			extension.Text{Quiet: true, Text: check},
			extension.Text{Quiet: true, Text: uptime},
			extension.Text{Quiet: true, Text: restarts},
			extension.Pressed{Action: extension.Ask{Call: contract.Disable.Name, Label: "Disable", Asks: extension.Asks{Kind: extension.AsksYes}, Target: server.Machine}},
		}
	}
	return extension.Document{
		Says: "The machines Spwn keeps: started again when they stop, and watched by their check",
		Blocks: []extension.Block{extension.Table{
			Title:   "Servers",
			Aside:   extension.Text{Quiet: true, Text: strconv.Itoa(len(rows)) + " kept"},
			Columns: []string{"Machine", "Health", "Check", "Uptime", "Brought back", ""},
			None:    "This machine is no server: `spwn servers enable` makes it one.",
			Rows:    rows,
		}},
	}, nil
}
