package analyzers

import (
	"go/ast"
	"go/token"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what T-06 refuses in a proof: a test that leaves something the next one reads.
var Ordered = &analysis.Analyzer{
	Name: "spwnordered",
	Doc:  "no test depends on another: a test writes no variable of the package, and TestMain only runs the tests",
	Run:  runOrdered,
}

func runOrdered(pass *analysis.Pass) (any, error) {
	shared := map[string]bool{}
	for _, file := range pass.Files {
		for _, declaration := range file.Decls {
			if general, isGeneral := declaration.(*ast.GenDecl); isGeneral && general.Tok == token.VAR {
				for _, spec := range general.Specs {
					for _, name := range spec.(*ast.ValueSpec).Names {
						shared[name.Name] = true
					}
				}
			}
		}
	}
	for _, file := range pass.Files {
		filename := pass.Fset.Position(file.Pos()).Filename
		if !strings.HasSuffix(filename, "_test.go") {
			continue
		}
		for _, declaration := range file.Decls {
			function, isFunction := declaration.(*ast.FuncDecl)
			if !isFunction || function.Body == nil || function.Recv != nil {
				continue
			}
			switch {
			case function.Name.Name == "TestMain":
				if !runsOnly(function.Body) {
					say(pass, function.Pos(), "TestMain holds more than os.Exit(m.Run()): a state set before the tests is an order between them")
				}
			case strings.HasPrefix(function.Name.Name, "Test"):
				for _, written := range writes(function, shared) {
					say(pass, written.Pos(), "writes the variable `"+written.Name+"` of the package in "+function.Name.Name+": a test that leaves a state behind orders the tests; the state is built in the test")
				}
			}
		}
	}
	return nil, nil
}

func runsOnly(body *ast.BlockStmt) bool {
	if len(body.List) != 1 {
		return false
	}
	statement, isCall := body.List[0].(*ast.ExprStmt)
	if !isCall {
		return false
	}
	exit, isExit := statement.X.(*ast.CallExpr)
	if !isExit || len(exit.Args) != 1 {
		return false
	}
	run, isRun := exit.Args[0].(*ast.CallExpr)
	if !isRun {
		return false
	}
	selector, isSelector := run.Fun.(*ast.SelectorExpr)
	return isSelector && selector.Sel.Name == "Run"
}

func writes(function *ast.FuncDecl, shared map[string]bool) []*ast.Ident {
	local := map[string]bool{}
	if function.Type.Params != nil {
		for _, field := range function.Type.Params.List {
			for _, name := range field.Names {
				local[name.Name] = true
			}
		}
	}
	var written []*ast.Ident
	root := func(expr ast.Expr) *ast.Ident {
		for {
			switch e := expr.(type) {
			case *ast.Ident:
				return e
			case *ast.IndexExpr:
				expr = e.X
			case *ast.SelectorExpr:
				expr = e.X
			case *ast.StarExpr:
				expr = e.X
			case *ast.ParenExpr:
				expr = e.X
			default:
				return nil
			}
		}
	}
	ast.Inspect(function.Body, func(n ast.Node) bool {
		switch n := n.(type) {
		case *ast.AssignStmt:
			for _, left := range n.Lhs {
				ident := root(left)
				if ident == nil {
					continue
				}
				if n.Tok == token.DEFINE {
					if _, plain := left.(*ast.Ident); plain {
						local[ident.Name] = true
						continue
					}
				}
				if shared[ident.Name] && !local[ident.Name] {
					written = append(written, ident)
				}
			}
		case *ast.IncDecStmt:
			if ident := root(n.X); ident != nil && shared[ident.Name] && !local[ident.Name] {
				written = append(written, ident)
			}
		case *ast.ValueSpec:
			for _, name := range n.Names {
				local[name.Name] = true
			}
		case *ast.RangeStmt:
			if n.Tok == token.DEFINE {
				for _, key := range []ast.Expr{n.Key, n.Value} {
					if ident, isIdent := key.(*ast.Ident); isIdent {
						local[ident.Name] = true
					}
				}
			}
		}
		return true
	})
	return written
}
