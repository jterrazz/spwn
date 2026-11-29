package architecture_test

import (
	"go/ast"
	"go/types"
	"testing"
)

// invariant: rule owners-word: a whole file of the owner's is replaced by
// his word alone, station settings apply <name>. The word is the Replace
// of a settings.Write, which an Applier takes as a required argument and
// reads false unless told; it is set in two places and nowhere else: the
// command he types sets it on the call's input (settings/calls.ApplyIn),
// and the catalogue of settings/calls copies it into the Write, by an
// Apply that settings.apply alone calls. An app's then, a Machinefile's
// line, init and a move build neither and call no such Apply.
func ruleOwnersWord(w *world) []finding {
	var out []finding
	carriers := map[string]string{
		module + "/settings.Write":         "settings/calls",
		module + "/settings/calls.ApplyIn": "surface/cli/settings/apply",
	}
	words := map[string]bool{
		"(*" + module + "/settings/calls.Catalogue).Apply": true,
		"(" + module + "/settings/calls.Settings).Apply":   true,
	}
	home := func(f *file, t types.Type) (string, bool) {
		if p, ok := t.(*types.Pointer); ok {
			t = p.Elem()
		}
		named, ok := t.(*types.Named)
		if !ok || named.Obj().Pkg() == nil {
			return "", false
		}
		name := named.Obj().Pkg().Path() + "." + named.Obj().Name()
		pkg, carries := carriers[name]
		return name, carries && f.pkg != pkg
	}
	for _, f := range w.files {
		if f.test {
			continue
		}
		ast.Inspect(f.syntax, func(n ast.Node) bool {
			switch x := n.(type) {
			case *ast.CompositeLit:
				name, foreign := home(f, f.info.TypeOf(x))
				if !foreign {
					return true
				}
				for _, e := range x.Elts {
					if kv, keyed := e.(*ast.KeyValueExpr); keyed {
						if key, ok := kv.Key.(*ast.Ident); ok && key.Name != "Replace" {
							continue
						}
					}
					out = append(out, finding{"owners-word", f.at(e.Pos()), name + " given its Replace outside the owner's own apply by name"})
				}
			case *ast.CallExpr:
				sel, ok := x.Fun.(*ast.SelectorExpr)
				if !ok || f.pkg == "settings/calls" {
					return true
				}
				if fn, ok := f.info.Uses[sel.Sel].(*types.Func); ok && words[fn.FullName()] {
					out = append(out, finding{"owners-word", f.at(x.Pos()), fn.FullName() + " takes the owner's word: only settings.apply calls it"})
				}
			case *ast.AssignStmt:
				for _, l := range x.Lhs {
					sel, ok := l.(*ast.SelectorExpr)
					if !ok || sel.Sel.Name != "Replace" {
						continue
					}
					if name, foreign := home(f, f.info.TypeOf(sel.X)); foreign {
						out = append(out, finding{"owners-word", f.at(l.Pos()), name + " given its Replace outside the owner's own apply by name"})
					}
				}
			}
			return true
		})
	}
	return out
}

func TestOwnersWord(t *testing.T) { judge(t, "OwnersWord") }
