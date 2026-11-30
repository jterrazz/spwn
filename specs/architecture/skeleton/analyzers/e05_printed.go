package analyzers

import (
	"go/ast"
	"go/types"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what E-05 refuses: a secret handed to what prints, logs or words an error, by a function of fmt, log, slog or
// errors, or by a method of a logger or of a test. A struct that holds a secret, however deep, is one. It reads types,
// so the driver type-checks the package it judges. No Go type exists yet: the brick `core/kernel/secret` is outline,
// and S3-09 (accounts, where a sign-in could hold a token) is the lot that adds it. The rule names that package, and
// every type declared in it is a secret from the day it is.
var Printed = &analysis.Analyzer{
	Name: "spwnprinted",
	Doc:  "a secret is never printed, logged or put in an error: it opens through its one door",
	Run:  runPrinted,
}

const secretUnit = "/core/kernel/secret"

var printers = map[string]bool{"fmt": true, "log": true, "log/slog": true, "errors": true}

// value: the packages whose types print what their methods are handed.
var printing = map[string]bool{"log": true, "log/slog": true, "testing": true}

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
			what := ""
			if pkg, name, ok := qualified(named, call.Fun); ok && printers[pkg] {
				what = pkg + "." + name
			} else if method, isMethod := call.Fun.(*ast.SelectorExpr); isMethod && prints(pass.TypesInfo.TypeOf(method.X)) {
				what = types.ExprString(method.X) + "." + method.Sel.Name
			}
			if what == "" {
				return true
			}
			for _, argument := range call.Args {
				if secret(pass.TypesInfo.TypeOf(argument), map[types.Type]bool{}) {
					say(pass, argument.Pos(), "hands a secret to "+what+": a secret is shown as what it stands for and opens through its one door, never formatted")
				}
			}
			return true
		})
	}
	return nil, nil
}

func prints(t types.Type) bool {
	if pointer, isPointer := t.(*types.Pointer); isPointer {
		t = pointer.Elem()
	}
	named, isNamed := t.(*types.Named)
	return isNamed && named.Obj().Pkg() != nil && printing[named.Obj().Pkg().Path()]
}

func secret(t types.Type, seen map[types.Type]bool) bool {
	if t == nil || seen[t] {
		return false
	}
	seen[t] = true
	switch typed := t.(type) {
	case *types.Pointer:
		return secret(typed.Elem(), seen)
	case *types.Slice:
		return secret(typed.Elem(), seen)
	case *types.Array:
		return secret(typed.Elem(), seen)
	case *types.Map:
		return secret(typed.Key(), seen) || secret(typed.Elem(), seen)
	case *types.Named:
		if typed.Obj().Pkg() != nil && strings.HasSuffix(typed.Obj().Pkg().Path(), secretUnit) {
			return true
		}
		return secret(typed.Underlying(), seen)
	case *types.Struct:
		for i := range typed.NumFields() {
			if secret(typed.Field(i).Type(), seen) {
				return true
			}
		}
	}
	return false
}
