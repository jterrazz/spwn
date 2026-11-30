package skeleton

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path"
	"slices"
	"strconv"
	"strings"
)

var ruleS13 = Rule{ID: "S-13", Name: "every described document is held to its proofs", Protects: "a document described on the schema is listed in `Documents`, so its properties are on the page of what is supported and each is proved or pending: a description the gate does not hold is a set of properties nothing proves", Check: Tree.heldDocuments}

// invariant: a document described on the schema is held by the gate: the folder that describes one is the folder of
// a document `Documents` lists, so no description has properties that nothing proves and no line says wait.
func (t Tree) heldDocuments() []string {
	var v []string
	for _, file := range t.zoneFiles(isGo) {
		switch {
		case t.proof(file), strings.HasPrefix(file, kernel+"/schema/"), !t.describes(file):
		case !slices.ContainsFunc(Documents, func(d Described) bool { return d.Folder == path.Dir(file) }):
			v = append(v, file+": describes a document `Documents` does not list: its properties are on no page of what is supported, and none is proved or pending")
		}
	}
	return v
}

// value: whether a Go file writes the type of a described document, `Document[…]` of the schema brick, under
// whatever name the file imports the brick by.
func (t Tree) describes(file string) bool {
	raw, _ := fs.ReadFile(t.FS, file)
	parsed, err := parser.ParseFile(token.NewFileSet(), file, raw, parser.SkipObjectResolution)
	if err != nil {
		return false
	}
	var names []string
	for _, spec := range parsed.Imports {
		if imported, _ := strconv.Unquote(spec.Path.Value); imported == Module+"/"+kernel+"/schema" {
			name := "schema"
			if spec.Name != nil {
				name = spec.Name.Name
			}
			names = append(names, name)
		}
	}
	found := false
	ast.Inspect(parsed, func(n ast.Node) bool {
		var generic ast.Expr
		switch indexed := n.(type) {
		case *ast.IndexExpr:
			generic = indexed.X
		case *ast.IndexListExpr:
			generic = indexed.X
		}
		if selector, isSelector := generic.(*ast.SelectorExpr); isSelector && selector.Sel.Name == "Document" {
			if brick, isName := selector.X.(*ast.Ident); isName && slices.Contains(names, brick.Name) {
				found = true
			}
		}
		return !found
	})
	return found
}
