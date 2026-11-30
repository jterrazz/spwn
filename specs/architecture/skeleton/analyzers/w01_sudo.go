package analyzers

import (
	"go/ast"
	"regexp"
	"strings"

	"golang.org/x/tools/go/analysis"
)

// value: what W-01 refuses in the code that ships: a run as root reached any way but through the one port.
var Sudo = &analysis.Analyzer{
	Name: "spwnsudo",
	Doc:  "root is reached through one port: the adapters of `Root`, in core/engine/system, alone spell the way to it",
	Run:  runSudo,
}

// value: the word of root, written in two parts: the rule that refuses it is no place to spell it.
const root = "su" + "do"

// value: every spelling of a way to root: the word itself, the two other programs that run as root, and the
// question of osascript that reaches it.
var rootWord = regexp.MustCompile("(^|[^A-Za-z0-9_-])(" + root + "|do" + "as|pk" + "exec)($|[^A-Za-z0-9_-])|with administrator " + "privileges")

// value: the folder of the one port's adapters, the only code that spells root to run it.
const port = "core/engine/system/internal/infrastructure/root"

// value: the fields that hold the words which tell the owner the line to type, and `word`, which a schema names a need by.
var told = map[string]bool{"Repair": true, "When": true, "Summary": true, "Says": true, "Help": true, "Example": true, "Purpose": true, "Name": true, "Protects": true, "Doc": true}

func runSudo(pass *analysis.Pass) (any, error) {
	for _, file := range pass.Files {
		if proof(pass, file) || ported(pass.Fset.Position(file.Pos()).Filename) {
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
			if value, isText := text(lit); isText && rootWord.MatchString(value) && !tells(path) {
				say(pass, lit.Pos(), "spells a way to root outside the one port: a run as root goes through `RootPort` of core/engine/system, whose adapters alone spell it; the owner is told a line in a `Repair` or a `Summary`")
			}
			return true
		})
	}
	return nil, nil
}

// invariant: a file of the port is one right in its folder, whatever the root the tree is read from.
func ported(filename string) bool {
	_, rest, found := strings.Cut("/"+filename, "/"+port+"/")
	return found && !strings.Contains(rest, "/")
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
