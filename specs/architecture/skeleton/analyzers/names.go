package analyzers

import (
	"go/ast"
	"go/token"
	"path"
	"strconv"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: every code rule of the catalogue, each an analyzer of its own: what the editor shows, and what the tree is
// judged by through the driver of the skeleton.
var All = []*analysis.Analyzer{Home, Clock, Skipped, Tolerance, Ordered, Bare, Printed, Sudo, Locked}

// value: a file of a proof: a test, or what sits in a folder named `specs`, a kit or a fake.
func proof(filename string) bool {
	if strings.HasSuffix(filename, "_test.go") {
		return true
	}
	for _, part := range strings.Split(path.Dir(filename), "/") {
		if part == "specs" {
			return true
		}
	}
	return false
}

// value: the file's imports, by the name each answers to in it.
func imports(file *ast.File) map[string]string {
	named := map[string]string{}
	for _, spec := range file.Imports {
		imported, err := strconv.Unquote(spec.Path.Value)
		if err != nil {
			continue
		}
		name := path.Base(imported)
		if spec.Name != nil {
			name = spec.Name.Name
		}
		named[name] = imported
	}
	return named
}

// value: the package and the name of `pkg.Name`, when `pkg` is an import of the file.
func qualified(named map[string]string, expr ast.Expr) (pkg, name string, ok bool) {
	selector, isSelector := expr.(*ast.SelectorExpr)
	if !isSelector {
		return "", "", false
	}
	ident, isIdent := selector.X.(*ast.Ident)
	if !isIdent {
		return "", "", false
	}
	pkg, ok = named[ident.Name]
	return pkg, selector.Sel.Name, ok
}

func text(lit *ast.BasicLit) (string, bool) {
	if lit.Kind != token.STRING {
		return "", false
	}
	value, err := strconv.Unquote(lit.Value)
	return value, err == nil
}

func say(pass *analysis.Pass, at token.Pos, sentence string) {
	pass.Report(analysis.Diagnostic{Pos: at, Message: sentence})
}

// value: the rule of the catalogue each analyzer is, by the analyzer's name.
var ids = map[string]string{"spwnhome": "T-01", "spwnclock": "T-02", "spwntolerance": "T-04", "spwnskipped": "T-05", "spwnordered": "T-06", "spwnbare": "E-04", "spwnprinted": "E-05", "spwnsudo": "W-01", "spwnlocked": "W-02"}

func ID(a *analysis.Analyzer) string { return ids[a.Name] }
