package page

import (
	"encoding/json"
	"strconv"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/os/workflow/contract"
)

// invariant: the presenter is pure: it folds what `workflows.list` answered into the Workflows page of the OS space,
// one row a workflow, by its name, the agent it starts, the machine that agent works on and what starts it, as the
// answer says them; a workflow whose file no run reaches is a row that says why. Whose the workflows are is said once,
// in the head. It asks for nothing.
func Workflows(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Workflows
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Workflows))
	for i, workflow := range listed.Workflows {
		name := extension.Named{Label: workflow.Name, Mark: "flow"}
		if workflow.Unreached != "" {
			rows[i] = []extension.Cell{name, extension.Badge{Text: "Not read", Tone: extension.Warn}, extension.Text{}, extension.Text{Quiet: true, Text: workflow.Unreached}}
			continue
		}
		rows[i] = []extension.Cell{name, extension.Text{Text: workflow.Agent}, extension.Text{Quiet: true, Text: workflow.Machine}, extension.Text{Quiet: true, Text: started(workflow.Trigger)}}
	}
	return extension.Document{
		Says: counted(len(listed.Workflows)) + " · " + whose(listed.Project),
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Workflow", "Agent", "Machine", "Starts"},
			None:    "No workflow yet: a workflow is a file of the project's `workflows` folder.",
			Rows:    rows,
		}},
	}, nil
}

// value: the trigger as the page says it: on its clock, or when the folder it watches changes.
func started(trigger string) string {
	if clock, found := strings.CutPrefix(trigger, "clock "); found {
		return "on the clock " + clock
	}
	if watched, found := strings.CutPrefix(trigger, "watch "); found {
		return "when " + watched + " changes"
	}
	return trigger
}

func counted(workflows int) string {
	if workflows == 1 {
		return "1 workflow"
	}
	return strconv.Itoa(workflows) + " workflows"
}

func whose(project string) string {
	if project == "" {
		return "your own, outside any project"
	}
	return "of the project " + project
}
