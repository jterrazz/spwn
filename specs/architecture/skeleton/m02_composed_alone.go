package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleM02 = Rule{ID: "M-02", Name: "a bridge is an adapter the composition alone names", Protects: "a bridge fills a gateway of the application and shows no type of the wire, so the application and what the owner touches never learn what is behind it, and deleting it changes one line of the composition", Check: Tree.composedAlone}

var wireType = regexp.MustCompile(`(?m)^\s*export\s+(?:declare\s+)?(type|interface|enum|class)\s+(\w+)`)

var passedOn = regexp.MustCompile(`(?m)^\s*export\s+(?:type\s+)?(?:\*|\{[^}]*\})\s*from\b`)

// value: the adapters that stand in for an engine with content of their own, and reach nothing: each is one folder
// that fills the gateway of the engine. What the owner touches and the application never import one, so a page is
// written against the gateway and is the same page the day an engine answers it; the composition and the proofs of
// the front compose one.
var StandIns = []string{
	"app/desktop/src/infrastructure/outbound/demo",
}

// value: the stand-in of the table a path is in, empty for any other path.
func standInOf(p string) string {
	for _, standIn := range StandIns {
		if strings.HasPrefix(p+"/", standIn+"/") {
			return standIn
		}
	}
	return ""
}

func (t Tree) composedAlone() []string {
	var v []string
	for _, file := range t.zoneFiles(isScript) {
		for _, spec := range t.scriptImports(file) {
			standIn := standInOf(spec)
			front, _, _ := strings.Cut(standIn, "/infrastructure/")
			proofs := path.Dir(front) + "/specs/"
			if standIn != "" && standInOf(file) != standIn && !strings.HasPrefix(file, front+"/composition/") && !strings.HasPrefix(file, proofs) {
				v = append(v, fmt.Sprintf("%s: imports %s: what stands in for the engine is named by the composition alone, and everything else asks the gateway it fills", file, spec))
			}
			bridge := bridgeOf(spec)
			face, _, _ := strings.Cut(bridge, "/infrastructure/")
			if bridge != "" && bridgeOf(file) != bridge && !strings.HasPrefix(file, face+"/composition/") {
				v = append(v, fmt.Sprintf("%s: imports %s: a bridge is named by the composition alone, and everything else asks the gateway it fills", file, spec))
			}
		}
	}
	for _, bridge := range Bridges {
		face, _, _ := strings.Cut(bridge.Path, "/infrastructure/")
		files := t.files(bridge.Path, isScript)
		fills := false
		for _, file := range files {
			if strings.Contains(file, ".test.") || strings.Contains(file, "/__tests__/") {
				continue
			}
			fills = fills || slices.ContainsFunc(t.scriptImports(file), func(spec string) bool { return strings.HasPrefix(spec, face+"/application/gateway/") })
			raw, _ := fs.ReadFile(t.FS, file)
			for _, said := range wireType.FindAllStringSubmatch(string(raw), -1) {
				v = append(v, fmt.Sprintf("%s: exports %s %s: a bridge fills a gateway of the application and exports no type of the wire", file, said[1], said[2]))
			}
			if passedOn.Match(raw) {
				v = append(v, fmt.Sprintf("%s: exports from another file: a bridge fills a gateway of the application and exports no type of the wire", file))
			}
		}
		if len(files) > 0 && !fills {
			v = append(v, fmt.Sprintf("%s: fills no gateway: a bridge is an adapter of what `application/gateway` declares", bridge.Path))
		}
	}
	return v
}
