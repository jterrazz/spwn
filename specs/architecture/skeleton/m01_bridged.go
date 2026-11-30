package skeleton

import (
	"fmt"
	"io/fs"
	"strings"
)

var ruleM01 = Rule{ID: "M-01", Name: "what is replaced is reached through the bridges of one table", Protects: "the code that is replaced is not moved into the new tree: a face reaches it through a folder listed once, `Bridges`, so the swap is deleting each folder with its line, and it is done when the table is empty", Check: Tree.bridged}

func (t Tree) bridged() []string {
	var v []string
	reaches := map[string]bool{}
	for _, file := range t.zoneFiles(isScript) {
		for _, spec := range t.scriptImports(file) {
			switch bridge := bridgeOf(file); {
			case !strings.HasPrefix(spec, Legacy+"/"):
			case bridge == "":
				v = append(v, fmt.Sprintf("%s: imports %s: what is replaced is reached through a bridge of the table alone, and this file is in none", file, spec))
			default:
				reaches[bridge] = true
			}
		}
	}
	for _, bridge := range Bridges {
		if !strings.Contains(bridge.Path, "/infrastructure/outbound/") {
			v = append(v, fmt.Sprintf("%s: a bridge is an adapter that reaches out: a folder of `infrastructure/outbound`", bridge.Path))
		}
		if _, err := fs.Stat(t.FS, bridge.Path); err == nil && !reaches[bridge.Path] {
			v = append(v, fmt.Sprintf("%s: listed as a bridge to delete at the swap, and reaches nothing replaced: its line leaves the table", bridge.Path))
		}
	}
	return v
}
