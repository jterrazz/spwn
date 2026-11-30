package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: an agent of the project, as its `agent.yaml` says it; a folder no command reaches is listed by its name
// alone, with why.
type Agent struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Team        string `json:"team,omitempty"`
	Harness     string `json:"harness,omitempty"`
	Unreached   string `json:"unreached,omitempty"`
}

// value: the agents of the folder, and the project they are of; outside a project there is none, and they are your
// own Library's.
type Agents struct {
	Agents  []Agent `json:"agents"`
	Project string  `json:"project,omitempty"`
}

// value: one layer of a mind, a folder of the agent's, with its files by their path inside it.
type Layer struct {
	Name  string   `json:"name"`
	Files []string `json:"files"`
}

// value: one agent whole: what it says of itself, the folder it is, and its layers.
type Mind struct {
	Name        string  `json:"name"`
	Description string  `json:"description"`
	Team        string  `json:"team,omitempty"`
	Harness     string  `json:"harness"`
	Folder      string  `json:"folder"`
	Layers      []Layer `json:"layers"`
}

type Forked struct {
	From   string   `json:"from"`
	To     string   `json:"to"`
	Layers []string `json:"layers"`
}

type Exported struct {
	Agent   string `json:"agent"`
	Archive string `json:"archive"`
}

type Deleted struct {
	Name string `json:"name"`
}

// value: one agent of a project as another brick is handed it, which never reads how the agents are laid out: its
// name, the paths of its file and of its prompt below the project's folder, and its prompt when it has one.
type Prompt struct {
	Name  string
	File  string
	Path  string
	Bytes []byte
	Holds bool
}

// value: the agents of a project as another brick is handed them: the folder below the project's that keeps them,
// and each agent with its prompt.
type Kept struct {
	Folder  string
	Prompts []Prompt
}

type ListInput struct {
	Project string `json:"project" call:"flag" help:"a project of projects list, whose agents are read in its folder; this folder's when absent"`
}

type AgentInput struct {
	Agent string `json:"agent" call:"argument" help:"the agent"`
}

type CreateInput struct {
	Name    string `json:"name" call:"argument" help:"the new agent's name: lowercase letters, digits and dashes"`
	From    string `json:"from" call:"flag" help:"start from a Library agent"`
	Team    string `json:"team" call:"flag" help:"its team"`
	Harness string `json:"harness" call:"flag" help:"the tool that runs it: claude-code or codex"`
}

// value: an edit's fields, each nil when it is not given and cleared when it is given empty.
type EditInput struct {
	Agent   string  `json:"agent" call:"argument" help:"the agent"`
	Team    *string `json:"team" call:"flag" help:"its team; an empty value clears it"`
	Harness *string `json:"harness" call:"flag" help:"the tool that runs it: claude-code or codex; an empty value clears it"`
}

type ForkInput struct {
	Agent string `json:"agent" call:"argument" help:"the agent to copy"`
	As    string `json:"as" call:"flag" help:"the new agent's name"`
}

type ExportInput struct {
	Agent string `json:"agent" call:"argument" help:"the agent"`
	To    string `json:"to" call:"flag" help:"the folder the archive goes in; the project's when absent"`
}

type ImportInput struct {
	Archive string `json:"archive" call:"argument" help:"the archive, as export wrote it"`
	As      string `json:"as" call:"flag" help:"the agent's name; the archive's when absent"`
}

var List = call.Declaration[ListInput, Agents]{
	Name:    "agents.list",
	Summary: "List the agents of this folder's project, or of the project named: name, team, the tool that runs each.",
	Example: "agents list --project site",
	Errors:  []failure.Mode{UnknownProject, Unsafe, FilesFailed},
}

var Show = call.Declaration[AgentInput, Mind]{
	Name:    "agents.show",
	Summary: "Show one agent: its folder, what it is made of, its memory's layers.",
	Example: "agents show neo",
	Errors:  []failure.Mode{BadName, NotFound, Unsafe, FilesFailed},
}

var Create = call.Declaration[CreateInput, Mind]{
	Name:    "agents.create",
	Summary: "Create an agent with a blank memory, or from one the Library offers.",
	Example: "agents create neo --team core",
	Errors:  []failure.Mode{BadName, Exists, NotOffered, UnknownHarness, Unsafe, FilesFailed},
}

var Edit = call.Declaration[EditInput, Agent]{
	Name:    "agents.edit",
	Summary: "Change an agent's team or the tool that runs it; an empty value clears the field.",
	Example: "agents edit neo --harness codex",
	Errors:  []failure.Mode{BadName, NotFound, NothingAsked, UnknownHarness, Unsafe, FilesFailed},
}

var Delete = call.Declaration[AgentInput, Deleted]{
	Name:    "agents.delete",
	Summary: "Delete an agent and all of its memory, for good, after its name is typed.",
	Example: "agents delete neo --confirm neo",
	Errors:  []failure.Mode{BadName, NotFound, Unsafe, FilesFailed},
	Names:   "agent",
	Confirm: func(in AgentInput) confirmation.Action {
		return confirmation.Action{Consequence: "the agent " + in.Agent + " and all of its memory"}
	},
}

var Fork = call.Declaration[ForkInput, Forked]{
	Name:    "agents.fork",
	Summary: "Make a new agent with a copy of another's memory, its journal left behind.",
	Example: "agents fork neo --as neo-2",
	Errors:  []failure.Mode{BadName, NotFound, Exists, Unsafe, FilesFailed},
}

var Export = call.Declaration[ExportInput, Exported]{
	Name:    "agents.export",
	Summary: "Write an agent's memory as one archive file; never over an existing file.",
	Example: "agents export neo --to /Users/me/Backups",
	Errors:  []failure.Mode{BadName, NotFound, ArchiveExists, Unsafe, FilesFailed},
}

var Import = call.Declaration[ImportInput, Mind]{
	Name:    "agents.import",
	Summary: "Make an agent from an archive written by `export`.",
	Example: "agents import /Users/me/Backups/neo.tar.gz --as neo",
	Errors:  []failure.Mode{BadName, Exists, BadArchive, Unsafe, FilesFailed},
}

var (
	BadName = failure.Mode{
		Code:   "agent.bad-name",
		Type:   failure.Refused,
		When:   "the name is not one an agent takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `agents`",
		Repair: "name it like `neo` or `neo-2`",
	}
	NotFound = failure.Mode{
		Code:   "agent.not-found",
		Type:   failure.NotFound,
		When:   "this project has no agent of that name",
		Repair: "run `agents list` to read the names",
	}
	UnknownProject = failure.Mode{
		Code:   "agent.unknown-project",
		Type:   failure.NotFound,
		When:   "no project of this folder has that name, so it has no agents to list",
		Repair: "run `projects list` to read the names",
	}
	NotOffered = failure.Mode{
		Code:   "agent.not-offered",
		Type:   failure.NotFound,
		When:   "the Library offers no agent of that name",
		Repair: "name an agent of the Library's `agents`, or create a blank one with no --from",
	}
	Exists = failure.Mode{
		Code:   "agent.exists",
		Type:   failure.Refused,
		When:   "something of that name is already in the project's agents, and it is left as it is",
		Repair: "pick another name, or delete that agent first",
	}
	UnknownHarness = failure.Mode{
		Code:   "agent.unknown-harness",
		Type:   failure.Refused,
		When:   "the tool named is not one that runs an agent: claude-code or codex",
		Repair: "name claude-code or codex",
	}
	NothingAsked = failure.Mode{
		Code:   "agent.nothing-asked",
		Type:   failure.Refused,
		When:   "the edit names nothing to change",
		Repair: "name what changes with --team or --harness",
	}
	BadArchive = failure.Mode{
		Code:   "agent.bad-archive",
		Type:   failure.Refused,
		When:   "the archive is no agent's: it holds a link, a device, a name that leaves it or no agent.yaml, or is past its bound, and nothing of it landed",
		Repair: "export the agent again, and import that archive",
	}
	ArchiveExists = failure.Mode{
		Code:   "agent.archive-exists",
		Type:   failure.Refused,
		When:   "a file of the archive's name is already in that folder, and it is left as it is",
		Repair: "move that file away, or export to another folder with --to",
	}
	Unsafe = failure.Mode{
		Code:   "agent.unsafe",
		Type:   failure.Refused,
		When:   "a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it",
		Repair: "put the agent's folder back as a plain folder of yours, then run it again",
	}
	FilesFailed = failure.Mode{
		Code:   "agent.files-failed",
		Type:   failure.Failed,
		When:   "the files of the project could not be read or written",
		Repair: "run it again, and report the message above if it fails the same way",
	}
)
