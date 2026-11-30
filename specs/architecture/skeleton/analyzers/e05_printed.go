package analyzers

import (
	"go/ast"
	"go/types"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what E-05 refuses: a secret handed to what prints, logs or words an error. It reads types, so the driver
// type-checks the package it judges.
var Printed = &analysis.Analyzer{
	Name: "spwnprinted",
	Doc:  "a secret is never printed, logged or put in an error: it opens through its one door",
	Run:  runPrinted,
}

const secretUnit = "/core/kernel/secret"

var printers = map[string]bool{"fmt": true, "log": true, "log/slog": true, "errors": true}

func runPrinted(pass *analysis.Pass) (any, error) {
	if pass.TypesInfo == nil {
		return nil, nil
	}
	for _, file := range pass.Files {
		named := imports(file)
		ast.Inspect(file, func(n ast.Node) bool {
			call, isCall := n.(*ast.CallExpr)
			if !isCall {
				return true
			}
			pkg, name, ok := qualified(named, call.Fun)
			if !ok || !printers[pkg] {
				return true
			}
			for _, argument := range call.Args {
				if secret(pass.TypesInfo.TypeOf(argument)) {
					say(pass, argument.Pos(), "hands a secret to "+pkg+"."+name+": a secret is shown as what it stands for and opens through its one door, never formatted")
				}
			}
			return true
		})
	}
	return nil, nil
}

func secret(t types.Type) bool {
	for t != nil {
		switch typed := t.(type) {
		case *types.Pointer:
			t = typed.Elem()
		case *types.Slice:
			t = typed.Elem()
		case *types.Named:
			return typed.Obj().Pkg() != nil && strings.HasSuffix(typed.Obj().Pkg().Path(), secretUnit)
		default:
			return false
		}
	}
	return false
}
