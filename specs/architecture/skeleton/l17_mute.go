package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
)

var ruleL17 = Rule{ID: "L-17", Name: "what draws does no input and no output", Protects: "the generic UI and the presenters answer values an adapter writes, so one document is said the same to a person, to a pipe and as data", Check: Tree.mute}

var channels = []string{"os", "os/exec", "io", "bufio", "net", "syscall", "log"}

var printing = regexp.MustCompile(`fmt\.(Print|Fprint|Scan|Fscan)`)

// invariant: what draws does no input and no output: the generic UI and every presenter answer a value, which an
// adapter writes, so that one document is said the same to a person, to a pipe and as data.
func (t Tree) mute() []string {
	var v []string
	for _, file := range t.files(t.face()+"/presentation", isGo) {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if slices.Contains(channels, imported) {
				v = append(v, fmt.Sprintf("%s: imports %s: what draws answers a value, and does no input and no output", file, imported))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := printing.Find(raw); said != nil {
			v = append(v, fmt.Sprintf("%s: says %s: what draws answers a value, and does no input and no output", file, said))
		}
	}
	return v
}
