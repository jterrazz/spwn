package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: the file a folder is a project by, at its root.
const File = "spwn.yaml"

// value: the harness an agent thinks with when neither it nor its project names one.
const Starter = "claude-code"

// value: a project as its file declares it: where it lives below the folder Spwn runs in, `.` for that folder itself,
// and the harness its agents think with. Its agents are the Agent space's: `agents list --project <name>` reads them.
type Project struct {
	Name    string `json:"name"`
	Folder  string `json:"folder"`
	File    string `json:"file"`
	Harness string `json:"harness"`
}

// value: one agent of a project as the program hands it, which the project renders and never reads: its name, the
// paths of its file and of its prompt below the project's folder, and its prompt when it holds one.
type Agent struct {
	Name   string
	File   string
	Prompt string
	Says   []byte
	Holds  bool
}

// value: the agents of a project as the program hands them: the folder below the project's that keeps them, and each
// agent, in the order of their names.
type Kept struct {
	Folder string
	Agents []Agent
}

type Listed struct {
	Name   string `json:"name"`
	Folder string `json:"folder"`
	Agents int    `json:"agents"`
	// value: every file its agents' run folders hold is what the last apply wrote, and an apply would change nothing.
	Applied bool `json:"applied"`
}

type Projects struct {
	Projects []Listed `json:"projects"`
}

// value: what a rule of the project found: the file or the key it is about, what it says, and how to repair it. One
// that blocks keeps the project from being applied; the others are advice.
type Issue struct {
	Path   string `json:"path"`
	Says   string `json:"says"`
	Repair string `json:"repair"`
	Blocks bool   `json:"blocks"`
}

// value: one file of an agent's run folder an apply writes or removes, by its path from the project's folder;
// byHand when what is there is not what the last apply left.
type Change struct {
	Agent  string `json:"agent"`
	Path   string `json:"path"`
	ByHand bool   `json:"byHand"`
}

type Plan struct {
	Project    string   `json:"project"`
	Valid      bool     `json:"valid"`
	Issues     []Issue  `json:"issues"`
	Adds       []Change `json:"adds"`
	Overwrites []Change `json:"overwrites"`
	Removes    []Change `json:"removes"`
}

type Applied struct {
	Project    string   `json:"project"`
	Adds       []Change `json:"adds"`
	Overwrites []Change `json:"overwrites"`
	Removes    []Change `json:"removes"`
}

// value: one thing installed for the project that its file does not declare, by its path from the project's folder.
type Row struct {
	Path string `json:"path"`
	Says string `json:"says"`
}

type Drift struct {
	Project string `json:"project"`
	Rows    []Row  `json:"rows"`
}

type None struct{}

type Named struct {
	Project string `json:"project" call:"argument,optional" help:"a name of projects list; this folder's when absent"`
}

type New struct {
	Name    string `json:"name" call:"argument" help:"the folder's and the project's name"`
	Harness string `json:"harness" call:"flag" help:"the starter agent's tool; claude-code when absent"`
}

var List = call.Declaration[None, Projects]{
	Name:    "projects.list",
	Summary: "List the projects of your Studio: where each lives, how many agents, whether its files match what was applied.",
	Example: "projects list",
	Errors:  []failure.Mode{BadFile, Unreadable},
}

var Show = call.Declaration[Named, Project]{
	Name:    "projects.show",
	Summary: "Show a project, by default the one of this folder: its folder, its file, the harness of its agents.",
	Example: "projects show",
	Errors:  []failure.Mode{NoProject, UnknownProject, BadFile, Unreadable},
}

var Create = call.Declaration[New, Project]{
	Name:    "projects.create",
	Summary: "Create a new folder ./<name> holding a project: its file and a starter agent. Nothing is written outside the new folder.",
	Example: "projects create site",
	Errors:  []failure.Mode{BadName, UnknownHarness, Exists, Unreadable},
}

var PlanOf = call.Declaration[None, Plan]{
	Name:    "projects.plan",
	Summary: "Check this folder's project against its rules and say what apply would add, overwrite and remove. It changes nothing.",
	Example: "projects plan --json",
	Errors:  []failure.Mode{NoProject, BadFile, Unreadable},
}

var Apply = call.Declaration[None, Applied]{
	Name:    "projects.apply",
	Summary: "Make the plan true: write each agent's files into its run folder.",
	Example: "projects apply --yes",
	Errors:  []failure.Mode{NoProject, BadFile, Unreadable, Invalid, NotWritten, NotRecorded},
	Confirm: func(None) confirmation.Action {
		return confirmation.Action{Consequence: "each file the plan overwrites or removes in the agents' run folders is lost, a file edited by hand among them"}
	},
	Acts: true,
}

var Diff = call.Declaration[None, Drift]{
	Name:    "projects.diff",
	Summary: "List what is installed apart from what the project declares. It refuses nothing and changes nothing.",
	Example: "projects diff",
	Errors:  []failure.Mode{NoProject, BadFile, Unreadable},
}

var (
	NoProject = failure.Mode{
		Code:   "project.no-project",
		Type:   failure.NotFound,
		When:   "this folder holds no spwn.yaml",
		Repair: "run it in the folder of a project, or make one with `spwn projects create <name>`",
	}
	UnknownProject = failure.Mode{
		Code:   "project.unknown-project",
		Type:   failure.NotFound,
		When:   "no project of this folder has that name",
		Repair: "run `spwn projects list` to read the names",
	}
	BadFile = failure.Mode{
		Code:   "project.bad-file",
		Type:   failure.Refused,
		When:   "spwn.yaml is not the declaration of a project",
		Repair: "write it as YAML with `name` and an optional `harness`, and nothing else: each agent is declared by its own file, which `spwn agents create` writes, never in spwn.yaml",
	}
	Unreadable = failure.Mode{
		Code:   "project.unreadable",
		Type:   failure.Refused,
		When:   "the folder of the project does not give a file of the project",
		Repair: "make every file of the project a plain file below its folder, with no link on its way",
	}
	BadName = failure.Mode{
		Code:   "project.bad-name",
		Type:   failure.Refused,
		When:   "a project's name is lowercase letters, digits and dashes, a letter or a digit first",
		Repair: "name it like `site` or `my-app`",
	}
	UnknownHarness = failure.Mode{
		Code:   "project.unknown-harness",
		Type:   failure.Refused,
		When:   "this build renders no agent for that harness",
		Repair: "name claude-code or codex",
	}
	Exists = failure.Mode{
		Code:   "project.exists",
		Type:   failure.Refused,
		When:   "this folder already holds a name of the new project's, and nothing was written",
		Repair: "name the project otherwise, or remove what is there",
	}
	Invalid = failure.Mode{
		Code:   "project.invalid",
		Type:   failure.Refused,
		When:   "a rule of the project blocks it, so nothing was written",
		Repair: "run `spwn projects plan` and repair each issue that blocks",
	}
	NotWritten = failure.Mode{
		Code:   "project.not-written",
		Type:   failure.Failed,
		When:   "a file of a run folder could not be written or removed; the changes before it were made, and the record says so",
		Repair: "read the cause, repair it, then apply again",
	}
	NotRecorded = failure.Mode{
		Code:   "project.not-recorded",
		Type:   failure.Failed,
		When:   "the run folders were written, and the record of what was written could not be; the record before stays whole",
		Repair: "read the cause, repair it, then apply again: what is already there is no change",
	}
)
