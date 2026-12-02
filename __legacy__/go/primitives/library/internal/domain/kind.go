package domain

import "spwn.sh/primitives/library/contract"

// value: one kind of the Library: the word a file says under `kind:`, and the folder of a source that holds them.
type Kind struct {
	Word   string
	Folder string
}

// value: the kinds of the Library, closed: four that nest for a machine and its Machinefile, three of the Agent
// space, two of the OS space.
var Kinds = []Kind{
	{"image", "images"}, {"plugin", "plugins"}, {"pack", "packs"}, {"template", "templates"}, {"machinefile", "machinefiles"},
	{"agent", "agents"}, {"team", "teams"}, {"skill", "skills"},
	{"workflow", "workflows"}, {"project", "projects"},
}

// value: the words of a kind the Library no longer has, each with the words of its refusal: read only to be refused.
var Retired = map[string]string{
	"kit":  "a kit is a plugin pack now: write `kind: pack`, in `packs/`",
	"kits": "a kit is a plugin pack now: its folder is `packs/`",
}

// invariant: a kind is one of the list, by its word or its folder; a retired word is refused with the one it became,
// never read as it.
func KindOf(written string) (Kind, error) {
	for _, kind := range Kinds {
		if written == kind.Word || written == kind.Folder {
			return kind, nil
		}
	}
	if said, isRetired := Retired[written]; isRetired {
		return Kind{}, contract.BadKind.Of(written + ": " + said)
	}
	return Kind{}, contract.BadKind.Of(written)
}

// value: the text a new file of a kind starts from: its kind and a summary to write, and nothing it would have to
// name.
func Starter(kind Kind) []byte {
	return []byte("kind: " + kind.Word + "\nsummary: 'What it is for, in one sentence.'\n")
}
