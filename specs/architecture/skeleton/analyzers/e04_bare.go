package analyzers

import (
	"go/ast"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what E-04 refuses in the code that ships: an error that crosses a contract with no failure of its own.
var Bare = &analysis.Analyzer{
	Name: "spwnbare",
	Doc:  "no bare error leaves the application or the contract of a unit: a failure is its mode's, with its code and its repair",
	Run:  runBare,
}

func crossing(pass *analysis.Pass, file *ast.File) bool {
	filename := pass.Fset.Position(file.Pos()).Filename
	return !proof(pass, file) && (strings.Contains(filename, "/application/") || strings.Contains(filename, "/contract/") || strings.HasPrefix(filename, "application/") || strings.HasPrefix(filename, "contract/"))
}

func runBare(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if !crossing(pass, file) {
			continue
		}
		named := imports(file)
		ast.Inspect(file, func(n ast.Node) bool {
			returned, isReturn := n.(*ast.ReturnStmt)
			if !isReturn {
				return true
			}
			for _, result := range returned.Results {
				call, isCall := result.(*ast.CallExpr)
				if !isCall {
					continue
				}
				pkg, name, ok := qualified(named, call.Fun)
				if ok && (pkg == "errors" && name == "New" || pkg == "fmt" && name == "Errorf") {
					say(pass, call.Pos(), "returns "+pkg+"."+name+": a failure that leaves a unit is one of its modes, declared with its code and its repair, `Mode.Of` or `Mode.Because`")
				}
			}
			return true
		})
	}
	return nil, nil
}
