package skeleton

import (
	"fmt"
	"go/ast"
	"slices"
	"strings"
)

var ruleW03 = Rule{ID: "W-03", Name: "a destructive call declares its confirmation", Protects: "a call that deletes, forgets or resets states what it destroys, through the `Confirm` of its declaration, so the surface asks before it runs", Check: Tree.confirmed}

// value: the verbs of a call that destroys what it names.
var destroying = []string{"delete", "remove", "destroy", "forget", "reset", "wipe", "erase", "purge"}

func (t Tree) confirmed() []string {
	var v []string
	for _, file := range t.parsed(t.shipped) {
		ast.Inspect(file.File, func(n ast.Node) bool {
			lit, isLit := n.(*ast.CompositeLit)
			if !isLit {
				return true
			}
			name, confirms := "", false
			for _, element := range lit.Elts {
				if pair, isPair := element.(*ast.KeyValueExpr); isPair {
					if key, isKey := pair.Key.(*ast.Ident); isKey {
						switch key.Name {
						case "Name":
							name = unquoted(pair.Value)
						case "Confirm":
							confirms = true
						}
					}
				}
			}
			_, verb, dotted := strings.Cut(name, ".")
			if dotted && slices.Contains(destroying, verb) && !confirms && isDeclaration(lit.Type) {
				v = append(v, fmt.Sprintf("%s:%d: the call `%s` destroys and declares no `Confirm`: it states what is lost, so the surface asks first", file.Path, file.Set.Position(lit.Pos()).Line, name))
			}
			return true
		})
	}
	return t.owed("W-03", v)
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
