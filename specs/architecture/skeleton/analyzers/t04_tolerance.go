package analyzers

import (
	"go/ast"
	"slices"

	"golang.org/x/tools/go/analysis"
)

// value: what T-04 refuses in a proof: a second chance, and a tolerance.
var Tolerance = &analysis.Analyzer{
	Name: "spwntolerance",
	Doc:  "a proof never retries and never tolerates: it states the exact answer",
	Run:  runTolerance,
}

var waiting = []string{"Eventually", "Eventuallyf", "EventuallyWithT", "Never", "Neverf", "Retry", "WaitFor", "Poll"}

var approximate = []string{"InDelta", "InDeltaf", "InDeltaSlice", "InDeltaMapValues", "InEpsilon", "InEpsilonf", "InEpsilonSlice"}

var asserting = []string{"Error", "Errorf", "Fatal", "Fatalf", "Fail", "FailNow"}

var streams = []string{"stdout", "stderr", "output", "golden"}

func calls(n ast.Node, names []string) (string, bool) {
	call, isCall := n.(*ast.CallExpr)
	if !isCall {
		return "", false
	}
	switch fun := call.Fun.(type) {
	case *ast.Ident:
		return fun.Name, slices.Contains(names, fun.Name)
	case *ast.SelectorExpr:
		return fun.Sel.Name, slices.Contains(names, fun.Sel.Name)
	}
	return "", false
}

func runTolerance(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if !proof(pass.Fset.Position(file.Pos()).Filename) {
			continue
		}
		named := imports(file)
		ast.Inspect(file, func(n ast.Node) bool {
			if name, found := calls(n, waiting); found {
				say(pass, n.Pos(), "calls "+name+" in a proof: a proof does not wait for a state to come; the state is handed, or the event is")
			}
			if name, found := calls(n, approximate); found {
				say(pass, n.Pos(), "calls "+name+" in a proof: a tolerance is an answer that was not stated; state the exact one")
			}
			if loop, isLoop := n.(*ast.ForStmt); isLoop {
				asserts := false
				ast.Inspect(loop.Body, func(inner ast.Node) bool {
					if _, found := calls(inner, asserting); found {
						asserts = true
					}
					return !asserts
				})
				if asserts {
					say(pass, loop.Pos(), "loops around an assertion in a proof: a retry hides a failure; a table is a range over its cases, and the answer is read once")
				}
			}
			if call, isCall := n.(*ast.CallExpr); isCall && len(call.Args) == 2 {
				if pkg, name, ok := qualified(named, call.Fun); ok && pkg == "strings" && name == "Contains" {
					if stream, isStream := streamOf(call.Args[0]); isStream {
						say(pass, call.Pos(), "reads `"+stream+"` with strings.Contains in a proof: a stream is a golden, held whole and exact")
					}
				}
			}
			return true
		})
	}
	return nil, nil
}

func streamOf(expr ast.Expr) (string, bool) {
	if ident, isIdent := expr.(*ast.Ident); isIdent && slices.Contains(streams, ident.Name) {
		return ident.Name, true
	}
	return "", false
}
