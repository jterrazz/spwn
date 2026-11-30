package analyzers

import (
	"go/ast"
	"go/types"

	"golang.org/x/tools/go/analysis"
)

// value: what W-02 refuses: a lock that a panic, or a return nobody wrote, leaves held.
var Locked = &analysis.Analyzer{
	Name: "spwnlocked",
	Doc:  "a lock is released by defer: the statement after Lock defers its Unlock",
	Run:  runLocked,
}

var releases = map[string]string{"Lock": "Unlock", "RLock": "RUnlock"}

func runLocked(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		ast.Inspect(file, func(n ast.Node) bool {
			block, isBlock := n.(*ast.BlockStmt)
			if !isBlock {
				return true
			}
			for at, statement := range block.List {
				held, release, locks := lock(statement)
				if !locks {
					continue
				}
				if at+1 < len(block.List) && defers(block.List[at+1], held, release) {
					continue
				}
				say(pass, statement.Pos(), "locks "+held+" without deferring "+release+" on the next line: a lock is released by defer, so a panic leaves it free")
			}
			return true
		})
	}
	return nil, nil
}

func lock(statement ast.Stmt) (held, release string, locks bool) {
	expression, isExpression := statement.(*ast.ExprStmt)
	if !isExpression {
		return "", "", false
	}
	call, isCall := expression.X.(*ast.CallExpr)
	if !isCall || len(call.Args) != 0 {
		return "", "", false
	}
	method, isMethod := call.Fun.(*ast.SelectorExpr)
	if !isMethod {
		return "", "", false
	}
	release, locks = releases[method.Sel.Name]
	return types.ExprString(method.X), release, locks
}

func defers(statement ast.Stmt, held, release string) bool {
	deferred, isDefer := statement.(*ast.DeferStmt)
	if !isDefer {
		return false
	}
	method, isMethod := deferred.Call.Fun.(*ast.SelectorExpr)
	return isMethod && method.Sel.Name == release && types.ExprString(method.X) == held
}
