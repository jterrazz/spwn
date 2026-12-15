package page

import (
	"encoding/json"
	"strconv"

	"spwn.sh/core/extension"
	"spwn.sh/core/os/project/contract"
)

// invariant: the presenter is pure: it folds what `projects.list` answered into the Projects page of the OS space, one
// row a project, by its name, its folder, how many agents it has and whether its last apply still holds, as the answer
// says them. It asks for nothing.
func Projects(answer json.RawMessage) (extension.Document, error) {
	var listed contract.Projects
	if err := json.Unmarshal(answer, &listed); err != nil {
		return extension.Document{}, err
	}
	rows := make([][]extension.Cell, len(listed.Projects))
	for i, project := range listed.Projects {
		applied := extension.Badge{Text: "Applied", Tone: extension.OK}
		if !project.Applied {
			applied = extension.Badge{Text: "Not applied", Tone: extension.Warn}
		}
		rows[i] = []extension.Cell{extension.Named{Label: project.Name, Mark: "folder"}, extension.Text{Quiet: true, Text: project.Folder}, extension.Text{Text: counted(project.Agents, "agent")}, applied}
	}
	return extension.Document{
		Says: counted(len(listed.Projects), "project") + " in the folder Spwn runs in",
		Blocks: []extension.Block{extension.Table{
			Columns: []string{"Project", "Folder", "Agents", "Files"},
			None:    "No project yet: `spwn projects create <name>` makes one.",
			Rows:    rows,
		}},
	}, nil
}

func counted(things int, thing string) string {
	if things == 1 {
		return "1 " + thing
	}
	return strconv.Itoa(things) + " " + thing + "s"
}
