package skeleton

import (
	"fmt"
	"go/ast"
	"slices"
	"strings"
)

var ruleW03 = Rule{ID: "W-03", Name: "a destructive call declares its confirmation", Protects: "a call that deletes, forgets or resets states what it destroys through the `Confirm` of its declaration, a function that answers the kernel's `confirmation.Action`, so the surface asks before it runs", Check: Tree.confirmed}

// value: the verbs of a call that destroys what it names.
var destroying = []string{"delete", "remove", "destroy", "forget", "reset", "wipe", "erase", "purge"}

func (t Tree) confirmed() []string {
	var v []string
	files := t.parsed(t.shipped)
	asking := map[string]bool{}
	for _, file := range files {
		for _, declaration := range file.File.Decls {
			if function, isFunction := declaration.(*ast.FuncDecl); isFunction && function.Recv == nil && answersAction(function.Type) {
				asking[function.Name.Name] = true
			}
		}
	}
	for _, file := range files {
		ast.Inspect(file.File, func(n ast.Node) bool {
			lit, isLit := n.(*ast.CompositeLit)
			if !isLit || !isDeclaration(lit.Type) {
				return true
			}
			name, confirm := "", ast.Expr(nil)
			for _, element := range lit.Elts {
				if pair, isPair := element.(*ast.KeyValueExpr); isPair {
					if key, isKey := pair.Key.(*ast.Ident); isKey {
						switch key.Name {
						case "Name":
							name = unquoted(pair.Value)
						case "Confirm":
							confirm = pair.Value
						}
					}
				}
			}
			_, verb, dotted := strings.Cut(name, ".")
			at := fmt.Sprintf("%s:%d", file.Path, file.Set.Position(lit.Pos()).Line)
			switch {
			case !dotted || !slices.Contains(destroying, verb):
			case confirm == nil:
				v = append(v, fmt.Sprintf("%s: the call `%s` destroys and declares no `Confirm`: it states what is lost, so the surface asks first", at, name))
			case !confirmsByAction(confirm, asking):
				v = append(v, fmt.Sprintf("%s: the call `%s` declares a `Confirm` that does not answer `confirmation.Action`: the confirmation is the kernel's, a function that says what is lost", at, name))
			}
			return true
		})
	}
	return t.owed("W-03", v)
}

// invariant: the kernel's `Action` is named by its own package, or by the API of extensions, whose `Action` is that
// one type under the only name an extension may import.
func isConfirmationAction(expr ast.Expr) bool {
	selector, isSelector := expr.(*ast.SelectorExpr)
	if !isSelector {
		return false
	}
	pkg, isIdent := selector.X.(*ast.Ident)
	return isIdent && (pkg.Name == "confirmation" || pkg.Name == "extension") && selector.Sel.Name == "Action"
}

func answersAction(function *ast.FuncType) bool {
	return function.Results != nil && len(function.Results.List) == 1 && isConfirmationAction(function.Results.List[0].Type)
}

// value: a `Confirm` that is the kernel's: a function literal that answers `confirmation.Action`, or the name of a
// function of the tree that does.
func confirmsByAction(confirm ast.Expr, asking map[string]bool) bool {
	switch typed := confirm.(type) {
	case *ast.FuncLit:
		return answersAction(typed.Type)
	case *ast.Ident:
		return asking[typed.Name]
	case *ast.SelectorExpr:
		return asking[typed.Sel.Name]
	}
	return false
}

func isDeclaration(expr ast.Expr) bool {
	var base ast.Expr
	switch typed := expr.(type) {
	case *ast.IndexListExpr:
		base = typed.X
	case *ast.IndexExpr:
		base = typed.X
	default:
		return false
	}
	selector, isSelector := base.(*ast.SelectorExpr)
	return isSelector && selector.Sel.Name == "Declaration"
}
