package analyzers

import (
	"go/ast"
	"go/token"
	"path"
	"slices"
	"strconv"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: every code rule of the catalogue, each an analyzer of its own: what the editor shows, and what the tree is
// judged by through the driver of the skeleton.
var All = []*analysis.Analyzer{Home, Clock, Skipped, Tolerance, Ordered, Bare, Printed, Sudo, Locked}

// value: the folders of the code a unit lives in, under which a folder `specs` is the marked one of a unit.
var zones = []string{"core", "primitives", "extensions", "store", "app"}

// invariant: a file is a proof only where it really is one: a `_test.go`, a kit (its package is named `…test`), or
// a file of the marked `specs` folder of a unit. The `specs` folder at the root holds programs that run and models
// that ship to the tests, and none of it is a test.
func proof(pass *analysis.Pass, file *ast.File) bool {
	filename := pass.Fset.Position(file.Pos()).Filename
	if strings.HasSuffix(filename, "_test.go") || strings.HasSuffix(file.Name.Name, "test") {
		return true
	}
	zoned := false
	for _, part := range strings.Split(path.Dir(filename), "/") {
		zoned = zoned || slices.Contains(zones, part)
		if part == "specs" && zoned {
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
