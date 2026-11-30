package skeleton

import "fmt"

var ruleE01 = Rule{ID: "E-01", Name: "a failure is its unit's own and says its repair", Protects: "a code opens with the name of the unit that declares it, and its sentence and its repair are written: a person who meets the failure knows whose it is and what to do", Check: Tree.owned}

func (t Tree) owned() []string {
	var v []string
	for _, file := range t.parsed(t.shipped) {
		unit := t.unitName(file.Path)
		if unit == "" {
			continue
		}
		for _, mode := range file.modes() {
			switch {
			case mode.Code != "" && !headed(mode.Code, unit+"."):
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
