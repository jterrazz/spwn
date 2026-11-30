package skeleton

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"strconv"
	"strings"
)

// value: one `failure.Mode` as the code declares it: the variable that holds it, its file and line, and the literal
// of its code, its sentence and its repair.
type declaredMode struct {
	Name   string
	File   string
	Line   int
	Code   string
	When   string
	Repair string
	Lit    *ast.BasicLit
}

// value: a Go file of the tree, read with its comments.
type parsedFile struct {
	Path string
	File *ast.File
	Set  *token.FileSet
}

// value: the Go files of the tree that a rule reads, parsed; a file that does not parse is left to the compiler.
func (t Tree) parsed(keep func(file string) bool) []parsedFile {
	var read []parsedFile
	for _, file := range t.goFiles() {
		if !keep(file) {
			continue
		}
		raw, err := fs.ReadFile(t.FS, file)
		if err != nil {
			continue
		}
		set := token.NewFileSet()
		if parsed, err := parser.ParseFile(set, file, raw, parser.ParseComments); err == nil {
			read = append(read, parsedFile{Path: file, File: parsed, Set: set})
		}
	}
	return read
}

func (t Tree) shipped(file string) bool { return !t.proof(file) }

func unquoted(expr ast.Expr) string {
	lit, isLit := expr.(*ast.BasicLit)
	if !isLit || lit.Kind != token.STRING {
		return ""
	}
	value, _ := strconv.Unquote(lit.Value)
	return value
}

func isMode(expr ast.Expr) bool {
	switch typed := expr.(type) {
	case *ast.SelectorExpr:
		ident, isIdent := typed.X.(*ast.Ident)
		return isIdent && ident.Name == "failure" && typed.Sel.Name == "Mode"
	case *ast.Ident:
		return typed.Name == "Mode"
	}
	return false
}

// value: the modes a file declares, in its order.
func (p parsedFile) modes() []declaredMode {
	var found []declaredMode
	names := map[*ast.CompositeLit]string{}
	ast.Inspect(p.File, func(n ast.Node) bool {
		if spec, isSpec := n.(*ast.ValueSpec); isSpec {
			for at, value := range spec.Values {
				if lit, isLit := value.(*ast.CompositeLit); isLit && at < len(spec.Names) {
					names[lit] = spec.Names[at].Name
				}
			}
		}
		lit, isLit := n.(*ast.CompositeLit)
		if !isLit || !isMode(lit.Type) {
			return true
		}
		mode := declaredMode{Name: names[lit], File: p.Path, Line: p.Set.Position(lit.Pos()).Line}
		for _, element := range lit.Elts {
			pair, isPair := element.(*ast.KeyValueExpr)
			if !isPair {
				continue
			}
			key, isKey := pair.Key.(*ast.Ident)
			if !isKey {
				continue
			}
			switch key.Name {
			case "Code":
				mode.Code = unquoted(pair.Value)
				mode.Lit, _ = pair.Value.(*ast.BasicLit)
			case "When":
				mode.When = unquoted(pair.Value)
			case "Repair":
				mode.Repair = unquoted(pair.Value)
			}
		}
		found = append(found, mode)
		return true
	})
	return found
}

func (t Tree) unitName(file string) string {
	return t.Bricks[t.brickOf(file)].Name
}

func headed(value, prefix string) bool { return strings.HasPrefix(value, prefix) }
