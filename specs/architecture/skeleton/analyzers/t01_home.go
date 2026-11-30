package analyzers

import (
	"go/ast"
	"regexp"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what T-01 refuses in a proof: the owner's home, read or named.
var Home = &analysis.Analyzer{
	Name: "spwnhome",
	Doc:  "a proof never reads or names the owner's home: it runs in a folder made for it",
	Run:  runHome,
}

var homeWord = regexp.MustCompile(`^(~|\$HOME|\$\{HOME\})(/|$)`)

var homeFolders = []string{"Users", "home", "root"}

const homeRepair = "a proof runs in `t.TempDir()` and is handed that home"

func runHome(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if !proof(pass.Fset.Position(file.Pos()).Filename) {
			continue
		}
		named := imports(file)
		ast.Inspect(file, func(n ast.Node) bool {
			switch n := n.(type) {
			case *ast.CallExpr:
				if pkg, name, ok := qualified(named, n.Fun); ok && pkg == "os" && (name == "Getenv" || name == "LookupEnv") && len(n.Args) == 1 {
					if lit, isLit := n.Args[0].(*ast.BasicLit); isLit {
						if value, _ := text(lit); value == "HOME" {
							say(pass, n.Pos(), "reads $HOME in a proof: "+homeRepair)
						}
					}
				}
			case *ast.SelectorExpr:
				if pkg, name, ok := qualified(named, n); ok && pkg == "os" && name == "UserHomeDir" {
					say(pass, n.Pos(), "calls os.UserHomeDir in a proof: "+homeRepair)
				}
			case *ast.BasicLit:
				value, isText := text(n)
				if !isText {
					return true
				}
				if homeWord.MatchString(value) {
					say(pass, n.Pos(), "names the home by `"+value+"` in a proof: "+homeRepair)
				}
				for _, folder := range homeFolders {
					if strings.HasPrefix(value, "/"+folder+"/") || value == "/"+folder {
						say(pass, n.Pos(), "names a folder of the owner's machine, `"+value+"`, in a proof: "+homeRepair)
					}
				}
			}
			return true
		})
	}
	return nil, nil
}
