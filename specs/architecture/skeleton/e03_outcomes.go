package skeleton

import (
	"fmt"
	"go/ast"
	"io/fs"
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
	var proofs []string
	for _, file := range t.goFiles() {
		if t.proof(file) {
			raw, _ := fs.ReadFile(t.FS, file)
			proofs = append(proofs, string(raw))
		}
	}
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
					if !strings.Contains(strings.Join(proofs, "\n"), code) {
						v = append(v, fmt.Sprintf("%s:%d: declares `%s` and no spec ends in it: a proof raises the code, and says its sentence", file.Path, file.Set.Position(element.Pos()).Line, code))
					}
				}
			}
			return true
		})
	}
	return t.owed("E-03", v)
}
