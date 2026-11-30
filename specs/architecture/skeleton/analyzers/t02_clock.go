package analyzers

import (
	"go/ast"
	"slices"

	"golang.org/x/tools/go/analysis"
)

// value: what T-02 refuses in a proof: the real clock.
var Clock = &analysis.Analyzer{
	Name: "spwnclock",
	Doc:  "a proof never reads the real clock and never waits on it: time is handed",
	Run:  runClock,
}

var reading = []string{"Now", "Since", "Until", "Sleep", "After", "AfterFunc", "Tick", "NewTimer", "NewTicker"}

func runClock(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if !proof(pass.Fset.Position(file.Pos()).Filename) {
			continue
		}
		named := imports(file)
		ast.Inspect(file, func(n ast.Node) bool {
			if selector, isSelector := n.(*ast.SelectorExpr); isSelector {
				if pkg, name, ok := qualified(named, selector); ok && pkg == "time" && slices.Contains(reading, name) {
					say(pass, selector.Pos(), "uses time."+name+" in a proof: the real clock is never read or waited on; time is handed, as the fake clock of the unit gives it")
				}
			}
			return true
		})
	}
	return nil, nil
}
