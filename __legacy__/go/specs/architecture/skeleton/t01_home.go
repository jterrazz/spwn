package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleT01 = Rule{ID: "T-01", Name: "no proof reads or names the owner's home", Protects: "a proof runs in a folder made for it and is handed that home: `os.UserHomeDir`, `$HOME`, `~` and the folders of a person's machine are never read or named", Check: Tree.homeless}

func (t Tree) homeless() []string {
	return t.judged(analyzers.Home, false)
}
