package page

import (
	"encoding/json"
	"strconv"
	"strings"

	"spwn.sh/core/agent/sandbox/contract"
	"spwn.sh/core/extension"
)

// value: the machine a list of sandboxes is said on when it names none.
const thisMac = "This Mac"

// invariant: the presenter is pure: it folds what `sandboxes.list` answered into the Sandboxes page of the Agent space,
// one row a sandbox, by its name, its agents, the first of which leads, and whether it runs, as the answer says; a
// sandbox whose file no command reaches is a row that says why. The machine the sandboxes are on, and whose they are,
// are said once, in the head.
func Sandboxes(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Sandboxes
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Sandboxes))
	for i, sandbox := range listed.Sandboxes {
		name := extension.Named{Label: sandbox.Name, Mark: "box"}
		switch {
		case sandbox.Unreached != "":
			rows[i] = []extension.Cell{name, extension.Text{Quiet: true, Text: sandbox.Unreached}, extension.Badge{Text: "Not read", Tone: extension.Warn}}
		case sandbox.Runs:
			rows[i] = []extension.Cell{name, extension.Text{Quiet: true, Text: agents(sandbox.Agents)}, extension.Badge{Text: "Running", Tone: extension.OK}}
		default:
			rows[i] = []extension.Cell{name, extension.Text{Quiet: true, Text: agents(sandbox.Agents)}, extension.Badge{Text: "Stopped", Tone: extension.Plain}}
		}
	}
	machine := listed.Machine
	if machine == "" {
		machine = thisMac
	}
	return extension.Document{
		Says: counted(len(listed.Sandboxes)) + " on " + machine + " · " + whose(listed.Project),
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Sandbox", "Agents", "State"},
			None:    "No sandbox yet: `spwn sandboxes create <name>` makes one.",
			Rows:    rows,
		}},
	}, nil
}

func agents(names []string) string {
	switch len(names) {
	case 0:
		return "no agent"
	case 1:
		return names[0] + " leads"
	}
	return names[0] + " leads · " + strings.Join(names[1:], ", ")
}

func counted(sandboxes int) string {
	if sandboxes == 1 {
		return "1 sandbox"
	}
	return strconv.Itoa(sandboxes) + " sandboxes"
}

func whose(project string) string {
	if project == "" {
		return "your own, outside any project"
	}
	return "of the project " + project
}
