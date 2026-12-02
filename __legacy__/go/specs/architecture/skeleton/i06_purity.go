package skeleton

import (
	"fmt"
	"slices"
)

var ruleI06 = Rule{ID: "I-06", Name: "a contract and a domain do no I/O", Protects: "what is true with nothing running stays true: no file, no network, no clock, no process", Check: Tree.purity}

var // value: what the standard library reaches the world through, closed to a contract and a domain.
impure = []string{"os", "os/exec", "os/signal", "net", "net/http", "io/fs", "time", "math/rand", "math/rand/v2", "syscall"}

func (t Tree) purity() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		if layer <= domainLayer && slices.Contains(impure, imported) {
			v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter", file, imported))
		}
	})
	return v
}
