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

var ruleS13 = Rule{ID: "S-13", Name: "every described document is held to its proofs", Protects: "a document a person writes, described on the schema, is listed in `Documents`, so its properties are on the page of what is supported and each is proved or pending: a description the gate does not hold is a set of properties nothing proves. A record of the engine's memory is no such document: the engine writes it, through the store `record.Declare` reads it with, and the memory's own proofs judge it", Check: Tree.heldDocuments}

// invariant: a document a person writes, described on the schema, is held by the gate: the folder that describes one
// is the folder of a document `Documents` lists, so no description has properties that nothing proves and no line
// says wait. The one description it leaves is a record of the engine's memory, the very description a store of
// `record` is declared with, or the function named there that makes it: no person writes it, its cases are a person's files, and the memory's tests prove it.
// Every other description in the same file is still held.
func (t Tree) heldDocuments() []string {
	var v []string
	recorded := t.memoryRecords()
	for _, file := range t.zoneFiles(isGo) {
		switch {
		case t.proof(file), strings.HasPrefix(file, kernel+"/schema/"), !t.describes(file, recorded):
		case !slices.ContainsFunc(Documents, func(d Described) bool { return d.Folder == path.Dir(file) }):
			v = append(v, file+": describes a document `Documents` does not list: its properties are on no page of what is supported, and none is proved or pending")
		}
	}
	return v
}

func parsed(t Tree, file string) *ast.File {
	raw, _ := fs.ReadFile(t.FS, file)
	read, err := parser.ParseFile(token.NewFileSet(), file, raw, parser.SkipObjectResolution)
	if err != nil {
		return nil
	}
	return read
}

// value: the names a file imports a brick of the kernel by, `brick` itself when the import is not renamed.
func imported(read *ast.File, brick string) []string {
	var names []string
	for _, spec := range read.Imports {
		if at, _ := strconv.Unquote(spec.Path.Value); at == Module+"/"+kernel+"/"+brick {
			name := brick
			if spec.Name != nil {
				name = spec.Name.Name
			}
			names = append(names, name)
		}
	}
	return names
}

// value: every package of the tree a file imports, by the name the file gives it, as its folder.
func folders(read *ast.File) map[string]string {
	by := map[string]string{}
	for _, spec := range read.Imports {
		imported, _ := strconv.Unquote(spec.Path.Value)
		folder, ours := strings.CutPrefix(imported, Module+"/")
		if !ours {
			continue
		}
		name := path.Base(folder)
		if spec.Name != nil {
			name = spec.Name.Name
		}
		by[name] = folder
	}
	return by
}

// value: the descriptions a store of the engine's memory is declared with, each as `<folder>.<name>`: the third
// argument of a call to `record.Declare`, a name of the package that declares the store or of one it imports, or the
// function called there that makes it, as a history is made under the line its part says.
func (t Tree) memoryRecords() []string {
	var kept []string
	for _, file := range t.zoneFiles(isGo) {
		read := parsed(t, file)
		if t.proof(file) || read == nil {
			continue
		}
		records, folderOf := imported(read, "record"), folders(read)
		ast.Inspect(read, func(n ast.Node) bool {
			declared, isCall := n.(*ast.CallExpr)
			if !isCall || len(declared.Args) != 3 {
				return true
			}
			if called, isSelector := declared.Fun.(*ast.SelectorExpr); !isSelector || called.Sel.Name != "Declare" || !isName(called.X, records) {
				return true
			}
			described := declared.Args[2]
			if made, isCall := described.(*ast.CallExpr); isCall {
				described = made.Fun
			}
			switch described := described.(type) {
			case *ast.Ident:
				kept = append(kept, path.Dir(file)+"."+described.Name)
			case *ast.SelectorExpr:
				if brick, isIdent := described.X.(*ast.Ident); isIdent && folderOf[brick.Name] != "" {
					kept = append(kept, folderOf[brick.Name]+"."+described.Sel.Name)
				}
			}
			return true
		})
	}
	return kept
}

func isName(expr ast.Expr, names []string) bool {
	ident, isIdent := expr.(*ast.Ident)
	return isIdent && slices.Contains(names, ident.Name)
}

// value: whether a Go file writes the type of a described document, `Document[…]` of the schema brick, under
// whatever name the file imports the brick by, anywhere but in the declaration of a record of the memory.
func (t Tree) describes(file string, recorded []string) bool {
	read := parsed(t, file)
	if read == nil {
		return false
	}
	names := imported(read, "schema")
	found := false
	ast.Inspect(read, func(n ast.Node) bool {
		if spec, isValue := n.(*ast.ValueSpec); isValue && len(spec.Names) > 0 && !slices.ContainsFunc(spec.Names, func(name *ast.Ident) bool {
			return !slices.Contains(recorded, path.Dir(file)+"."+name.Name)
		}) {
			return false
		}
		if made, isFunc := n.(*ast.FuncDecl); isFunc && made.Recv == nil && slices.Contains(recorded, path.Dir(file)+"."+made.Name.Name) {
			return false
		}
		var generic ast.Expr
		switch indexed := n.(type) {
		case *ast.IndexExpr:
			generic = indexed.X
		case *ast.IndexListExpr:
			generic = indexed.X
		}
		if selector, isSelector := generic.(*ast.SelectorExpr); isSelector && selector.Sel.Name == "Document" && isName(selector.X, names) {
			found = true
		}
		return !found
	})
	return found
}
