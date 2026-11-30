package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: a team of the project, as its file says it, with the agents of the project whose `agent.yaml` names it; a
// file no command reaches is listed by its name alone, with why.
type Team struct {
	Name        string   `json:"name"`
	Title       string   `json:"title,omitempty"`
	Description string   `json:"description,omitempty"`
	Colour      string   `json:"colour,omitempty"`
	Agents      []string `json:"agents"`
	Unreached   string   `json:"unreached,omitempty"`
}

// value: the teams of the folder, and the project whose agents belong to them; outside a project there is none, and
// they are your own Library's.
type Teams struct {
	Teams   []Team `json:"teams"`
	Project string `json:"project,omitempty"`
}

type ListInput struct{}

type TeamInput struct {
	Team string `json:"team" call:"argument" help:"the team"`
}

var List = call.Declaration[ListInput, Teams]{
	Name:    "teams.list",
	Summary: "List the teams of this project, with the agents of the project that belong to each.",
	Example: "teams list",
	Errors:  []failure.Mode{Unsafe, FilesFailed},
}

var Show = call.Declaration[TeamInput, Team]{
	Name:    "teams.show",
	Summary: "Show one team: its name, its description, its colour, its agents. A team is a file; no command writes it.",
	Example: "teams show core",
	Errors:  []failure.Mode{BadName, NotFound, Unsafe, FilesFailed},
}

var (
	BadName = failure.Mode{
		Code:   "team.bad-name",
		Type:   failure.Refused,
		When:   "the name is not one a team takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `teams`",
		Repair: "name it like `core`",
	}
	NotFound = failure.Mode{
		Code:   "team.not-found",
		Type:   failure.NotFound,
		When:   "this project has no team of that name",
		Repair: "run `teams list` to read the names",
	}
	Unsafe = failure.Mode{
		Code:   "team.unsafe",
		Type:   failure.Refused,
		When:   "a link, a file of two names or of another owner is on the way, and nothing is read through it",
		Repair: "put the teams folder back as a plain folder of yours, then run it again",
	}
	FilesFailed = failure.Mode{
		Code:   "team.files-failed",
		Type:   failure.Failed,
		When:   "the files of the project could not be read, or a team's file is no team's",
		Repair: "run it again, and report the message above if it fails the same way",
	}
)
