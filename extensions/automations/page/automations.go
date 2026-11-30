package page

import (
	"encoding/json"
	"fmt"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/automations/contract"
)

// value: what each group says of a job, and whether a person may remove it from here.
var groups = map[string]struct {
	badge     extension.Badge
	removable bool
}{
	"failing": {extension.Badge{Text: "Failing", Tone: extension.Warn}, true},
	"spwn":    {extension.Badge{Text: "Spwn's own", Tone: extension.Plain}, false},
	"other":   {extension.Badge{Text: "Yours", Tone: extension.Plain}, true},
}

// invariant: the presenter is pure: it folds what `automations.list` answered into one table of the machine's jobs,
// in the order it answered them; a job of a group no row says is refused, and Spwn's own is never offered for removal.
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
			act = extension.Pressed{Action: extension.Ask{Call: contract.Remove.Name, Label: "Remove", Weight: "danger", Asks: extension.Asks{Kind: extension.AsksYes}, Arguments: map[string]string{"label": job.Label}, Target: listed.Machine}}
		}
		rows[i] = []extension.Cell{
			extension.Named{Label: job.Label, Mark: "layers"},
			runs,
			extension.Text{Quiet: true, Text: strconv.Itoa(job.Exit)},
			group.badge,
			act,
		}
	}
	return extension.Document{
		Says: "What runs by itself on a machine, with no window",
		Blocks: []extension.Block{extension.Table{
			Title:   "Automations",
			Aside:   extension.Text{Quiet: true, Text: fmt.Sprintf("%d on %s", len(rows), listed.Machine)},
			Columns: []string{"Label", "Now", "Last exit", "Group", ""},
			None:    "Nothing runs by itself on this machine.",
			Rows:    rows,
		}},
	}, nil
}
