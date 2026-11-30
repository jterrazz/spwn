package skeleton

import (
	"fmt"
	"path"
	"strings"
)

var ruleI15 = Rule{ID: "I-15", Name: "only one file names the bricks of the spaces", Protects: "a space is reached from outside the spaces by `core/core.go` alone, which hands its bricks to the engine: a program composes the core and never reaches into a space", Check: Tree.handed}

// invariant: from outside the spaces, a brick of a space is named by one file, and by the proofs. A presenter of the
// command line reads the documents of a contract, which names no brick it could ask.
func (t Tree) handed() []string {
	var v []string
	presenters := path.Join(t.face(), "presentation/presenter") + "/"
	for _, file := range t.zoneFiles(isGo) {
		if t.Zones[t.zoneOf(file)].Space != "" || t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			if isLocal && inside == path.Dir(coreFile) && !t.Zones[t.zoneOf(file)].Program {
				v = append(v, fmt.Sprintf("%s: imports %s: the composed core is a program's to import, and no unit below it", file, inside))
			}
			if strings.HasPrefix(file, presenters) && strings.HasSuffix(inside, "/contract") {
				continue
			}
			if space := t.Zones[t.zoneOf(inside)].Space; isLocal && space != "" {
				v = append(v, fmt.Sprintf("%s: imports %s, a brick of the space %s: only `%s` names the bricks of the spaces", file, inside, space, coreFile))
			}
		}
	}
	return v
}
