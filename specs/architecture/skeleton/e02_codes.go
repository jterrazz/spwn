package skeleton

import (
	"fmt"
	"go/ast"
)

var ruleE02 = Rule{ID: "E-02", Name: "a code is declared once", Protects: "a code names one failure: two modes never share one, and no string literal of the code that ships spells it outside its declaration", Check: Tree.coded}

func (t Tree) coded() []string {
	var v []string
	declared := map[string]string{}
	files := t.parsed(t.shipped)
	for _, file := range files {
		for _, mode := range file.modes() {
			if mode.Code == "" {
				continue
			}
			if first, twice := declared[mode.Code]; twice {
				v = append(v, fmt.Sprintf("%s:%d: the code `%s` is declared again: %s declares it first", mode.File, mode.Line, mode.Code, first))
				continue
			}
			declared[mode.Code] = fmt.Sprintf("%s:%d", mode.File, mode.Line)
		}
	}
	for _, file := range files {
		declarations := map[*ast.BasicLit]bool{}
		for _, mode := range file.modes() {
			declarations[mode.Lit] = true
		}
		ast.Inspect(file.File, func(n ast.Node) bool {
			if lit, isLit := n.(*ast.BasicLit); isLit && !declarations[lit] {
				if _, isCode := declared[unquoted(lit)]; isCode {
					v = append(v, fmt.Sprintf("%s:%d: spells the code `%s` outside its declaration: the mode is named, never its code", file.Path, file.Set.Position(lit.Pos()).Line, unquoted(lit)))
				}
			}
			return true
		})
	}
	return t.owed("E-02", v)
}
