package page

import (
	"encoding/json"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machinefile/contract"
)

// invariant: the presenter is pure: it folds what `machinefile.plan` answered into the page of a machine's Machinefile,
// and says nothing the answer did not give: the file, the digest of the plan, and each step in its order, by its key,
// what it does and what it runs, an admin step marked. Its head offers Apply on a plan that holds a step: made on the
// machine the plan is of, it hands back the digest of this very plan as `seen` and asks a yes, so the engine runs that
// plan or nothing, and refuses it once the plan is no longer the one shown.
func Plan(answer json.RawMessage) (extension.Document, error) {
	var plan contract.Plan
	if err := json.Unmarshal(answer, &plan); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(plan.Steps))
	for i, step := range plan.Steps {
		as := extension.Badge{Tone: extension.Plain, Text: "User"}
		if step.Root {
			as = extension.Badge{Tone: extension.Warn, Text: "Admin"}
		}
		rows[i] = []extension.Cell{extension.Text{Text: step.Key}, extension.Text{Text: step.Does}, extension.Text{Quiet: true, Text: step.Run}, as}
	}
	document := extension.Document{
		Says: plan.File + " · " + counted(len(plan.Steps)),
		Blocks: []extension.Block{
			extension.Facts{Title: "Plan", Facts: []extension.Fact{{Label: "File", Value: extension.Text{Text: plan.File}}, {Label: "Digest", Value: extension.Text{Text: plan.Digest}}}},
			extension.Table{Title: "Steps", Columns: []string{"Key", "Does", "Runs", "As"}, None: "Nothing to do: " + plan.Machine + " is what " + plan.File + " declares.", Rows: rows},
		},
	}
	if len(plan.Steps) > 0 {
		document.Actions = []extension.Button{extension.Ask{Call: contract.Apply.Name, Label: "Apply", Target: plan.Machine, Arguments: map[string]string{"seen": plan.Digest}, Asks: extension.Asks{Kind: extension.AsksYes}, Weight: "primary"}}
	}
	return document, nil
}

func counted(steps int) string {
	if steps == 1 {
		return "1 step"
	}
	return strconv.Itoa(steps) + " steps"
}
