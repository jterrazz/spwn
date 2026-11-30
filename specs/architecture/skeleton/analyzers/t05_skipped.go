package analyzers

import (
	"go/ast"
	"slices"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what T-05 refuses in a proof: a test that does not run.
var Skipped = &analysis.Analyzer{
	Name: "spwnskipped",
	Doc:  "no test is skipped, and no build tag hides one",
	Run:  runSkipped,
}

var skips = []string{"Skip", "Skipf", "SkipNow"}

func runSkipped(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if !proof(pass.Fset.Position(file.Pos()).Filename) {
			continue
		}
		for _, group := range file.Comments {
			if group.Pos() > file.Package {
				break
			}
			for _, comment := range group.List {
				if strings.HasPrefix(comment.Text, "//go:build ") || strings.HasPrefix(comment.Text, "// +build ") {
					say(pass, comment.Pos(), "carries a build constraint in a proof: a test that a tag hides is a test that is skipped; it runs everywhere or it is not written")
				}
			}
		}
		ast.Inspect(file, func(n ast.Node) bool {
			if call, isCall := n.(*ast.CallExpr); isCall {
				if method, isMethod := call.Fun.(*ast.SelectorExpr); isMethod && slices.Contains(skips, method.Sel.Name) {
					say(pass, call.Pos(), "skips a test with "+method.Sel.Name+": a test that does not run proves nothing; it runs, or it is deleted")
				}
			}
			return true
		})
	}
	return nil, nil
}
