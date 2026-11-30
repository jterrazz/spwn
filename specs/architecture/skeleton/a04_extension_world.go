package skeleton

import (
	"fmt"
	"slices"
)

var ruleA04 = Rule{ID: "A-04", Name: "an extension reaches the world through its grants", Protects: "the handle is the only way to a machine, and a file of the host is touched by an adapter of an extension that declared it", Check: Tree.extensionWorld}

var // value: what reaches a machine or the host without the handle, closed to an extension; `os` opens to its adapters
// with the grant below.
reaching = []string{"os", "os/exec", "os/signal", "net", "net/http", "syscall"}

const hostFiles = "host-files"

func (t Tree) extensionWorld() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		home := t.Bricks[t.brickOf(file)]
		if home.Extension == nil || t.proof(file) || !slices.Contains(reaching, imported) {
			return
		}
		switch {
		case layer <= applicationLayer:
			v = append(v, fmt.Sprintf("%s: imports %s: the contract, the domain and the application of an extension reach a machine through the handle, and the host through a gateway of its application", file, imported))
		case imported != "os":
			v = append(v, fmt.Sprintf("%s: imports %s: no grant opens it to an extension; a command runs on a machine through the handle", file, imported))
		case layer != infrastructureLayer || !slices.Contains(home.Extension.Grants, hostFiles):
			v = append(v, fmt.Sprintf("%s: imports os: only an adapter of an extension that declares the grant `%s` touches a file of the host", file, hostFiles))
		}
	})
	return v
}
