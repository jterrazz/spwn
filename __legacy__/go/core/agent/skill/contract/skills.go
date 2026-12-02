package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

// value: a skill of the project, as its file says it; a file no command reaches is listed by its
// name alone, with why.
type Skill struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	File        string `json:"file,omitempty"`
	Unreached   string `json:"unreached,omitempty"`
}

// value: the skills of the folder, and the project they are of; outside a project there is none, and they are your
// own Library's.
type Skills struct {
	Skills  []Skill `json:"skills"`
	Project string  `json:"project,omitempty"`
}

// value: one skill whole: its file as written.
type Shown struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	File        string `json:"file"`
	Text        string `json:"text"`
}

type Deleted struct {
	Name string `json:"name"`
}

type ListInput struct{}

type SkillInput struct {
	Skill string `json:"skill" call:"argument" help:"the skill"`
}

type CreateInput struct {
	Name string `json:"name" call:"argument" help:"the new skill's name: lowercase letters, digits and dashes"`
}

var List = call.Declaration[ListInput, Skills]{
	Name:    "skills.list",
	Summary: "List the skill files of this project (or your own outside one), each with its description.",
	Example: "skills list",
	Errors:  []failure.Mode{Unsafe, FilesFailed},
}

var Show = call.Declaration[SkillInput, Shown]{
	Name:    "skills.show",
	Summary: "Print one skill's file as written.",
	Example: "skills show paper-reading",
	Errors:  []failure.Mode{BadName, NotFound, Unsafe, FilesFailed},
}

var Create = call.Declaration[CreateInput, Shown]{
	Name:    "skills.create",
	Summary: "Create a skill file from the starting text, and print its path. You change it by opening it.",
	Example: "skills create paper-reading",
	Errors:  []failure.Mode{BadName, Exists, Unsafe, FilesFailed},
}

var Delete = call.Declaration[SkillInput, Deleted]{
	Name:    "skills.delete",
	Summary: "Delete a skill's file, for good, after its name is typed.",
	Example: "skills delete paper-reading --confirm paper-reading",
	Errors:  []failure.Mode{BadName, NotFound, Unsafe, FilesFailed},
	Names:   "skill",
	Confirm: func(in SkillInput) confirmation.Action {
		return confirmation.Action{Consequence: "the skill " + in.Skill + " and its file"}
	},
}

var (
	BadName = failure.Mode{
		Code:   "skill.bad-name",
		Type:   failure.Refused,
		When:   "the name is not one a skill takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `skills`",
		Repair: "name it like `paper-reading`",
	}
	NotFound = failure.Mode{
		Code:   "skill.not-found",
		Type:   failure.NotFound,
		When:   "this project has no skill of that name: no file of its name that says `kind: skill`",
		Repair: "run `skills list` to read the names",
	}
	Exists = failure.Mode{
		Code:   "skill.exists",
		Type:   failure.Refused,
		When:   "something of that name is already in the project's skills, and it is left as it is",
		Repair: "pick another name, or delete that skill first",
	}
	Unsafe = failure.Mode{
		Code:   "skill.unsafe",
		Type:   failure.Refused,
		When:   "a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it",
		Repair: "put the skills folder back as a plain folder of yours, then run it again",
	}
	FilesFailed = failure.Mode{
		Code:   "skill.files-failed",
		Type:   failure.Failed,
		When:   "the files of the project could not be read or written",
		Repair: "run it again, and report the message above if it fails the same way",
	}
)
