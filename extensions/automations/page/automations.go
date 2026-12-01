package page

import (
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/automations/contract"
)

// value: what each group says of a job, and whether a person may remove it from here.
var groups = map[string]struct {
	badge     extension.Badge
	removable bool
}{
	"failing": {extension.Badge{Text: "Failing", Tone: extension.Warn}, true},
	"orphan":  {extension.Badge{Text: "Orphan", Tone: extension.Warn}, true},
	"spwn":    {extension.Badge{Text: "Spwn's own", Tone: extension.Plain}, false},
	"known":   {extension.Badge{Text: "Known app", Tone: extension.Plain}, true},
	"unknown": {extension.Badge{Text: "Unknown", Tone: extension.Plain}, true},
}

// invariant: the presenter is pure: it folds what `automations.list` answered into one table of the machine's jobs,
// in the order it answered them, and says the groups it folded beside it; a job of a group no row says is refused,
// Spwn's own is never offered for removal, and a removal is made on its job, the label its target, on the machine it
// names, and asks the label typed again.
func Automations(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Automations
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Automations))
	for i, job := range listed.Automations {
		group, known := groups[job.Group]
		if !known {
			return extension.Document{}, fmt.Errorf("the job %s is in the group %q, which no row says", job.Label, job.Group)
		}
		runs := extension.Text{Quiet: true, Text: "waits"}
		if job.PID > 0 {
			runs = extension.Text{Quiet: true, Text: "runs as " + strconv.Itoa(job.PID)}
		}
		var act extension.Cell = extension.Text{Quiet: true, Text: ""}
		if group.removable {
			act = extension.Pressed{Action: extension.Ask{Call: contract.Remove.Name, Label: "Remove", Weight: "danger", Asks: extension.Asks{Kind: extension.AsksName, Input: "label"}, Arguments: map[string]string{"machine": listed.Machine}, Target: job.Label}}
		}
		rows[i] = []extension.Cell{
			extension.Named{Label: job.Label, Mark: "layers"},
			extension.Text{Quiet: true, Text: job.App},
			runs,
			extension.Text{Quiet: true, Text: strconv.Itoa(job.Exit)},
			group.badge,
			act,
		}
	}
	aside := fmt.Sprintf("%d on %s", len(rows), listed.Machine)
	folded := make([]string, len(listed.Folded))
	for i, group := range listed.Folded {
		folded[i] = fmt.Sprintf("%d %s", group.Jobs, group.Group)
	}
	if len(folded) > 0 {
		aside += " · folded: " + strings.Join(folded, ", ")
	}
	return extension.Document{
		Says: "What runs by itself on a machine, with no window",
		Blocks: []extension.Block{extension.Table{
			Title:   "Automations",
			Aside:   extension.Text{Quiet: true, Text: aside},
			Columns: []string{"Label", "App", "Now", "Last exit", "Group", ""},
			None:    "Nothing that needs you runs by itself on this machine.",
			Rows:    rows,
		}},
	}, nil
}
