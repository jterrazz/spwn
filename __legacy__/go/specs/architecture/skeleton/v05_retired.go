package skeleton

import (
	"fmt"
	"go/ast"
	"go/token"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleV05 = Rule{ID: "V-05", Name: "a retired word stays retired", Protects: "the words the product gave up are no name of its code or of its files, in any of their forms, from one list", Check: Tree.revived}

// value: the one list of retired names, each word with every form that is the same word.
var retiredNames = map[string][]string{
	"daemon":      {"daemons"},
	"abstraction": {"abstractions"},
	"catalog":     {"catalogs"},
	"package":     {"packages"},
}

var camel = regexp.MustCompile(`[A-Z]+[a-z0-9]*|[a-z0-9]+`)

// value: the words of a name, whatever its case: `DaemonList`, `daemon_list` and `daemon-list` say daemon and list.
func nameWords(name string) []string {
	var words []string
	for _, part := range camel.FindAllString(name, -1) {
		words = append(words, strings.ToLower(part))
	}
	return words
}

func retiredIn(name string) (string, bool) {
	for _, word := range nameWords(name) {
		for retired, forms := range retiredNames {
			if word == retired || slices.Contains(forms, word) {
				return word, true
			}
		}
	}
	return "", false
}

func (t Tree) revived() []string {
	var v []string
	seen := map[string]bool{}
	for _, file := range t.goFiles() {
		for _, part := range strings.Split(strings.TrimSuffix(file, path.Ext(file)), "/") {
			if word, found := retiredIn(part); found && !seen[file+part] {
				seen[file+part] = true
				v = append(v, fmt.Sprintf("%s:1: is named with `%s`, a word the product gave up: the file and its folders say what the thing is now", file, word))
			}
		}
	}
	for _, file := range t.parsed(func(string) bool { return true }) {
		for _, ident := range givenNames(file.File) {
			if word, found := retiredIn(ident.Name); found {
				v = append(v, fmt.Sprintf("%s:%d: names `%s` with `%s`, a word the product gave up: the name says what the thing is now", file.Path, file.Set.Position(ident.Pos()).Line, ident.Name, word))
			}
		}
	}
	return t.owed("V-05", v)
}

// value: the names a file gives: its package, its functions, types, variables, fields, parameters and what a short
// declaration defines. What it only uses, a name another package gave, is never read: `ast.Package` is `go/ast`'s.
func givenNames(file *ast.File) []*ast.Ident {
	names := []*ast.Ident{file.Name}
	ast.Inspect(file, func(n ast.Node) bool {
		switch n := n.(type) {
		case *ast.FuncDecl:
			names = append(names, n.Name)
		case *ast.TypeSpec:
			names = append(names, n.Name)
		case *ast.ValueSpec:
			names = append(names, n.Names...)
		case *ast.Field:
			names = append(names, n.Names...)
		case *ast.AssignStmt:
			if n.Tok == token.DEFINE {
				for _, left := range n.Lhs {
					if ident, isIdent := left.(*ast.Ident); isIdent {
						names = append(names, ident)
					}
				}
			}
		}
		return true
	})
	return names
}
