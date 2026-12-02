package skeleton

import (
	"fmt"
	"go/ast"
	"go/token"

	"strings"
)

var ruleE03 = Rule{ID: "E-03", Name: "every declared outcome has a spec", Protects: "a mode a call declares is one a spec ends in: a failure no proof reaches is a sentence nobody has read", Check: Tree.specified}

func (t Tree) specified() []string {
	var v []string
	codes := map[string][]string{}
	for _, file := range t.parsed(t.shipped) {
		for _, mode := range file.modes() {
			if mode.Name != "" && mode.Code != "" {
				codes[t.brickOf(file.Path)+" "+mode.Name] = append(codes[t.brickOf(file.Path)+" "+mode.Name], mode.Code)
				codes[mode.Name] = append(codes[mode.Name], mode.Code)
			}
		}
	}
	asserted, assertedModes := t.assertions()
	for _, file := range t.parsed(t.shipped) {
		ast.Inspect(file.File, func(n ast.Node) bool {
			pair, isPair := n.(*ast.KeyValueExpr)
			if !isPair {
				return true
			}
			if key, isKey := pair.Key.(*ast.Ident); !isKey || key.Name != "Errors" {
				return true
			}
			list, isList := pair.Value.(*ast.CompositeLit)
			if !isList {
				return true
			}
			for _, element := range list.Elts {
				name := ""
				switch typed := element.(type) {
				case *ast.Ident:
					name = typed.Name
				case *ast.SelectorExpr:
					name = typed.Sel.Name
				}
				named := codes[t.brickOf(file.Path)+" "+name]
				if len(named) == 0 {
					named = codes[name]
				}
				for _, code := range named {
					if !strings.Contains(asserted, code) && !assertedModes[name] {
						v = append(v, fmt.Sprintf("%s:%d: declares `%s` and no spec ends in it: a proof raises the code, and says its sentence", file.Path, file.Set.Position(element.Pos()).Line, code))
					}
				}
			}
			return true
		})
	}
	return t.owed("E-03", v)
}

// value: what the proofs of the tree say a call ends in: every string they put where an outcome is asserted, joined, and
// the modes they name by their `.Code`. Where it is asserted is an argument of a call, a side of a comparison or an
// element of a table: a code in a comment, a constant that nothing compares or a name that only looks alike says
// nothing.
func (t Tree) assertions() (string, map[string]bool) {
	var said []string
	modes := map[string]bool{}
	for _, file := range t.parsed(t.proof) {
		var path []ast.Node
		ast.Inspect(file.File, func(n ast.Node) bool {
			if n == nil {
				path = path[:len(path)-1]
				return true
			}
			path = append(path, n)
			switch n := n.(type) {
			case *ast.BasicLit:
				if text := unquoted(n); text != "" && asserting(path) {
					said = append(said, text)
				}
			case *ast.SelectorExpr:
				if n.Sel.Name == "Code" && asserting(path) {
					switch mode := n.X.(type) {
					case *ast.Ident:
						modes[mode.Name] = true
					case *ast.SelectorExpr:
						modes[mode.Sel.Name] = true
					}
				}
			}
			return true
		})
	}
	return strings.Join(said, "\n"), modes
}

// value: whether the node at the end of the path stands where an outcome is asserted, through the arithmetic that joins
// words: an argument, a side of a comparison, an element of a table or the value of one of its fields.
func asserting(path []ast.Node) bool {
	for at := len(path) - 2; at >= 0; at-- {
		switch parent := path[at].(type) {
		case *ast.ParenExpr:
			continue
		case *ast.BinaryExpr:
			if parent.Op == token.EQL || parent.Op == token.NEQ {
				return true
			}
			continue
		case *ast.CallExpr, *ast.CompositeLit, *ast.KeyValueExpr:
			return true
		default:
			return false
		}
	}
	return false
}
