package analyzers

import (
	"go/ast"
	"regexp"

	"golang.org/x/tools/go/analysis"
)

// value: what W-01 refuses in the code that ships: a program that runs as root by itself.
var Sudo = &analysis.Analyzer{
	Name: "spwnsudo",
	Doc:  "the program never runs sudo: it tells the owner the line to type",
	Run:  runSudo,
}

// value: the word of root, written in two parts: the rule that refuses it is no place to spell it.
const root = "su" + "do"

var sudoWord = regexp.MustCompile("(^|[^A-Za-z0-9_-])" + root + "($|[^A-Za-z0-9_-])")

// value: the fields that hold the words which tell the owner the line to type, and `word`, which a schema names a need by.
var told = map[string]bool{"Repair": true, "When": true, "Summary": true, "Says": true, "Help": true, "Example": true, "Purpose": true, "Name": true, "Protects": true, "Doc": true}

func runSudo(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if proof(pass, file) {
			continue
		}
		var path []ast.Node
		ast.Inspect(file, func(n ast.Node) bool {
			if n == nil {
				path = path[:len(path)-1]
				return true
			}
			path = append(path, n)
			lit, isLit := n.(*ast.BasicLit)
			if !isLit {
				return true
			}
			if value, isText := text(lit); isText && sudoWord.MatchString(value) && !tells(path) {
				say(pass, lit.Pos(), "spells "+root+" outside the words that tell the owner the line to type: the program never runs as root; it names the line, in a `Repair` or a `Summary`")
			}
			return true
		})
	}
	return nil, nil
}

func tells(path []ast.Node) bool {
	for at := len(path) - 2; at >= 0; at-- {
		switch parent := path[at].(type) {
		case *ast.BinaryExpr, *ast.ParenExpr:
			continue
		case *ast.CallExpr:
			name, isName := parent.Fun.(*ast.Ident)
			return isName && name.Name == "word"
		case *ast.KeyValueExpr:
			key, isKey := parent.Key.(*ast.Ident)
			return isKey && told[key.Name]
		default:
			return false
		}
	}
	return false
}
