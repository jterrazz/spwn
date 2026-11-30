package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleW01 = Rule{ID: "W-01", Name: "the program never runs sudo", Protects: "the program tells the owner the line to type, in a `Repair` or a `Summary`, and spells sudo nowhere else", Check: Tree.unprivileged}

func (t Tree) unprivileged() []string {
	return t.judged(analyzers.Sudo, false)
}
