package skeleton

import (
	"fmt"
	"io/fs"
	"slices"
	"strings"
)

var ruleS14 = Rule{ID: "S-14", Name: "what is retired is kept apart", Protects: "a key a document no longer has is the words of a refusal, said out of kindness: every one is in the `retired.go` beside its description, which imports the schema alone, and no live description names an old shape", Check: Tree.retiredApart}

// value: the one file of a folder that names an old shape: the list of the keys its document no longer has.
const retiredFile = "retired.go"

// invariant: what is retired is kept apart from what lives: `schema.Retired` is called in a `retired.go` and nowhere
// else, the brick that gives it and proofs excepted, and that file imports the schema alone, so it can read nothing.
func (t Tree) retiredApart() []string {
	var v []string
	for _, file := range t.zoneFiles(isGo) {
		raw, _ := fs.ReadFile(t.FS, file)
		names := strings.Contains(string(raw), "schema.Retired(")
		switch isTheFile := strings.HasSuffix(file, "/"+retiredFile); {
		case t.proof(file), strings.HasPrefix(file, kernel+"/schema/"):
		case names && !isTheFile:
			v = append(v, fmt.Sprintf("%s: names a retired key: the keys a document no longer has are one list, in the `%s` beside its description", file, retiredFile))
		case isTheFile && !slices.Equal(t.imports(file), []string{Module + "/" + kernel + "/schema"}):
			v = append(v, fmt.Sprintf("%s: imports %v: the list of retired keys imports the schema alone, and reads nothing", file, t.imports(file)))
		}
	}
	return v
}
