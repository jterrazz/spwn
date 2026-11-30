package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleE01 = Rule{ID: "E-01", Name: "a failure is its unit's own and says its repair", Protects: "a code opens with the name of the unit that declares it, or with the noun of the calls it publishes, which the API holds a part's codes to, and its sentence and its repair are written: a person who meets the failure knows whose it is and what to do", Check: Tree.owned}

func (t Tree) owned() []string {
	var v []string
	for _, file := range t.parsed(t.shipped) {
		unit := t.unitName(file.Path)
		if unit == "" {
			continue
		}
		nouns := []string{unit + "."}
		for _, call := range t.Bricks[t.brickOf(file.Path)].Publishes.Calls {
			if noun, _, found := strings.Cut(call, "."); found && !slices.Contains(nouns, noun+".") {
				nouns = append(nouns, noun+".")
			}
		}
		for _, mode := range file.modes() {
			switch {
			case mode.Code != "" && !slices.ContainsFunc(nouns, func(noun string) bool { return headed(mode.Code, noun) }):
				v = append(v, fmt.Sprintf("%s:%d: the code `%s` does not open with `%s.`: a failure is the unit's own, and its code says whose", mode.File, mode.Line, mode.Code, unit))
			case mode.When == "":
				v = append(v, fmt.Sprintf("%s:%d: the failure `%s` says no `When`: it is written where it is declared", mode.File, mode.Line, mode.Code))
			case mode.Repair == "":
				v = append(v, fmt.Sprintf("%s:%d: the failure `%s` says no `Repair`: it tells what to do", mode.File, mode.Line, mode.Code))
			}
		}
	}
	return t.owed("E-01", v)
}
