package skeleton

import (
	"fmt"
	"strings"
)

var ruleL16 = Rule{ID: "L-16", Name: "a command crosses its face one way", Protects: "parsed, asked through a port, handed to a presenter, drawn by an adapter: what parses knows nothing of what draws, an adapter knows no presenter, and what reaches out is never started by what comes in", Check: Tree.flow}

// invariant: a command crosses its face one way: its words are parsed, its call is asked through a port, its
// document is handed to a presenter, and an adapter draws what the presenter said. So what parses and asks knows
// neither what draws nor what reaches out, what draws knows neither, an adapter knows the generic UI and no
// presenter, and what reaches out is never started by what comes in.
func (t Tree) flow() []string {
	var v []string
	face := t.face()
	for _, file := range t.files(face, isGo) {
		if t.proof(file) {
			continue
		}
		from := strings.TrimPrefix(file, face+"/")
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			to, within := strings.CutPrefix(inside+"/", face+"/")
			if !isLocal || !within {
				continue
			}
			switch {
			case strings.HasPrefix(from, "application/") && (strings.HasPrefix(to, "presentation/") || strings.HasPrefix(to, "infrastructure/")):
				v = append(v, fmt.Sprintf("%s: imports %s: a command crosses its face one way, and what parses and asks knows neither what draws nor what reaches out", file, inside))
			case strings.HasPrefix(from, "presentation/") && (strings.HasPrefix(to, "application/") || strings.HasPrefix(to, "infrastructure/")):
				v = append(v, fmt.Sprintf("%s: imports %s: a command crosses its face one way, and what draws knows neither what parses nor what reaches out", file, inside))
			case strings.HasPrefix(from, "infrastructure/") && strings.HasPrefix(to, "presentation/presenter/"):
				v = append(v, fmt.Sprintf("%s: imports %s: an adapter draws the generic UI and knows no presenter, so it knows no noun", file, inside))
			case strings.HasPrefix(from, "infrastructure/outbound/") && strings.HasPrefix(to, "infrastructure/inbound/"):
				v = append(v, fmt.Sprintf("%s: imports %s: what reaches out is never started by what comes in", file, inside))
			}
		}
	}
	return v
}
