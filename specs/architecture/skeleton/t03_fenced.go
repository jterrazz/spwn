package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleT03 = Rule{ID: "T-03", Name: "a proof reaches no real machine and no network", Protects: "a test runs on the fakes it is handed: `os/exec`, `net` and `net/http` are imported by the proofs that run the built program alone, each a line of one list that only shrinks", Check: Tree.fenced}

// value: the proofs that run the built program, or the toolchain that builds it, and why each must; a line leaves
// when its proof no longer does.
var runsTheProgram = map[string]string{
	"app/specs/home_test.go":                       "it builds the program and runs it, as a person does, in a home made for the run",
	"app/specs/deletion_test.go":                   "it builds the program with each extension deleted, and as a shipped build to read what its build carries",
	"app/specs/engine_test.go":                     "it asks the engine's socket, and stands one that answers beside it",
	"specs/architecture/skeleton/borders/main.go":  "it runs the proof of each border, as the gate does",
	"specs/architecture/skeleton/rewrites/main.go": "it reads the history of a range with git, as the gate does",
	memoryAdapter + "/crash_test.go":               "it kills a writer of the memory with no warning, which only a second process of its own can be",
}

// value: what reaches a real machine or the network from a proof.
var dialling = []string{"os/exec", "net", "net/http"}

func (t Tree) fenced() []string {
	var v []string
	for _, file := range t.goFiles() {
		if !t.proof(file) {
			continue
		}
		reached := slices.DeleteFunc(t.imports(file), func(imported string) bool { return !slices.Contains(dialling, imported) })
		_, listed := runsTheProgram[file]
		switch {
		case listed && len(reached) == 0:
			v = append(v, fmt.Sprintf("%s: listed as a proof that runs the built program, and imports none of %s: its line leaves the list", file, strings.Join(dialling, ", ")))
		case !listed:
			for _, imported := range reached {
				v = append(v, fmt.Sprintf("%s: imports %s: a proof reaches no real machine and no network; it runs on the fakes it is handed", file, imported))
			}
		}
	}
	return v
}
