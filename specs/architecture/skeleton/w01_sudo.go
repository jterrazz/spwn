package skeleton

import "spwn.sh/specs/architecture/skeleton/analyzers"

var ruleW01 = Rule{ID: "W-01", Name: "root is reached through one port", Protects: "a run as root goes through `RootPort` of `core/engine/system`: `sudo -n` in a guest Spwn made, one authorization per plan on a host; its adapters alone spell sudo, or another way to root, and anywhere else it is refused, but in a `Repair` or a `Summary` that tells the owner the line to type", Check: Tree.unprivileged}

func (t Tree) unprivileged() []string {
	return t.judged(analyzers.Sudo, false)
}
