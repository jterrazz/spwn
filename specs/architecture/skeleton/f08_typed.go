package skeleton

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleF08 = Rule{ID: "F-08", Name: "no test types what a system answers", Protects: "what a program prints in a proof is what its model in `specs/systems` answers from the state a case attested, never a text a test wrote: a machine of the kit of extensions is put `On` a fake system, a program a proof makes up is a model it declares beside it, and the proofs that still hand it an `Answer` are each a line of `specs/systems/typed.txt` with the lot that owes their models, a list that only shrinks", Check: Tree.typed}

// value: the list of the proofs that still type what a real program answers, each a line `<file>: <the lot that owes
// its models>: <the programs it waits for>`; a line leaves when its proof runs on a system. A program a proof makes up
// is no line: the proof declares its model beside it.
const typedList = "specs/systems/typed.txt"

// value: how a lot of the programme is named, as `S3-09` or `S3-14a`.
var owingLot = regexp.MustCompile(`^S\d-\d{2}[a-z]?$`)

func (t Tree) typed() []string {
	var v []string
	raw, _ := fs.ReadFile(t.FS, typedList)
	listed := map[string]bool{}
	for at, line := range strings.Split(strings.TrimSuffix(string(raw), "\n"), "\n") {
		if line == "" {
			continue
		}
		file, rest, _ := strings.Cut(line, ": ")
		lot, waits, _ := strings.Cut(rest, ": ")
		switch {
		case !owingLot.MatchString(lot) || waits == "":
			v = append(v, fmt.Sprintf("%s:%d: a line is `<file>: <the lot that owes its models>: <the programs it waits for>`", typedList, at+1))
		case listed[file]:
			v = append(v, fmt.Sprintf("%s:%d: %s is listed twice", typedList, at+1, file))
		}
		listed[file] = true
	}
	seen := map[string]bool{}
	for _, file := range t.goFiles() {
		if !t.proof(file) || path.Dir(file) == conformance || !slices.Contains(t.imports(file), Module+"/"+conformance) {
			continue
		}
		seen[file] = true
		answered := t.answered(file)
		switch {
		case listed[file] && answered == 0:
			v = append(v, fmt.Sprintf("%s: listed in %s, and hands no `Answer`: its line leaves the list", file, typedList))
		case !listed[file] && answered > 0:
			v = append(v, fmt.Sprintf("%s: hands a machine %d `Answer`: no test types what a system answers; put the machine `On` a system of `specs/systems`, whose models answer", file, answered))
		}
	}
	for _, file := range slices.Sorted(func(yield func(string) bool) {
		for file := range listed {
			if !yield(file) {
				return
			}
		}
	}) {
		if !seen[file] {
			v = append(v, fmt.Sprintf("%s: listed in %s, and is no proof that uses the kit of extensions: its line leaves the list", file, typedList))
		}
	}
	return v
}

// value: how many times a file calls a method named `Answer`.
func (t Tree) answered(file string) int {
	raw, err := fs.ReadFile(t.FS, file)
	if err != nil {
		return 0
	}
	parsed, err := parser.ParseFile(token.NewFileSet(), file, raw, 0)
	if err != nil {
		return 0
	}
	count := 0
	ast.Inspect(parsed, func(n ast.Node) bool {
		if call, ok := n.(*ast.CallExpr); ok {
			if selector, ok := call.Fun.(*ast.SelectorExpr); ok && selector.Sel.Name == "Answer" {
				count++
			}
		}
		return true
	})
	return count
}
