package page

import (
	"encoding/json"
	"strconv"

	"spwn.sh/core/agent/agent/contract"
	"spwn.sh/core/extension"
)

// invariant: the presenter is pure: it folds what `agents.list` answered into the Agents page of the Agent space, one
// row an agent, by its name, its team, the tool that runs it and what it says of itself, as its file says them; an
// agent whose file no command reaches is a row that says why. Whose the agents are is said once, in the head: the
// project's, or the owner's own outside one. Whether an agent runs is no part of the answer, so it is never said.
func Agents(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Agents
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Agents))
	for i, agent := range listed.Agents {
		name := extension.Named{Label: agent.Name, Mark: "agent"}
		if agent.Unreached != "" {
			rows[i] = []extension.Cell{name, extension.Badge{Text: "Not read", Tone: extension.Warn}, extension.Text{}, extension.Text{Quiet: true, Text: agent.Unreached}}
			continue
		}
		rows[i] = []extension.Cell{name, extension.Text{Text: agent.Team}, extension.Text{Quiet: true, Text: agent.Harness}, extension.Text{Quiet: true, Text: agent.Description}}
	}
	return extension.Document{
		Says: counted(len(listed.Agents)) + " · " + whose(listed.Project),
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Agent", "Team", "Runs in", "Says"},
			None:    "No agent yet: `spwn agents create <name>` makes one.",
			Rows:    rows,
		}},
	}, nil
}

func counted(agents int) string {
	if agents == 1 {
		return "1 agent"
	}
	return strconv.Itoa(agents) + " agents"
}

func whose(project string) string {
	if project == "" {
		return "your own, outside any project"
	}
	return "of the project " + project
}
