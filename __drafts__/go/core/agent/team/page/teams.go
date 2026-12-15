package page

import (
	"encoding/json"
	"strconv"
	"strings"

	"spwn.sh/core/agent/team/contract"
	"spwn.sh/core/extension"
)

// invariant: the presenter is pure: it folds what `teams.list` answered into the Teams page of the Agent space, one
// row a team, by its name, the title it is shown under, the agents that say they belong to it and what it says of
// itself; a team whose file no command reaches is a row that says why. Whose the teams are is said once, in the head.
func Teams(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Teams
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Teams))
	for i, team := range listed.Teams {
		name := extension.Named{Label: team.Name, Mark: "team"}
		if team.Unreached != "" {
			rows[i] = []extension.Cell{name, extension.Badge{Text: "Not read", Tone: extension.Warn}, extension.Text{}, extension.Text{Quiet: true, Text: team.Unreached}}
			continue
		}
		rows[i] = []extension.Cell{name, extension.Text{Text: team.Title}, extension.Text{Quiet: true, Text: members(team.Agents)}, extension.Text{Quiet: true, Text: team.Description}}
	}
	return extension.Document{
		Says: counted(len(listed.Teams)) + " · " + whose(listed.Project),
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Team", "Title", "Agents", "Says"},
			None:    "No team yet: a team is a file of the project's `teams` folder.",
			Rows:    rows,
		}},
	}, nil
}

func members(agents []string) string {
	if len(agents) == 0 {
		return "no agent"
	}
	return strings.Join(agents, ", ")
}

func counted(teams int) string {
	if teams == 1 {
		return "1 team"
	}
	return strconv.Itoa(teams) + " teams"
}

func whose(project string) string {
	if project == "" {
		return "your own, outside any project"
	}
	return "of the project " + project
}
