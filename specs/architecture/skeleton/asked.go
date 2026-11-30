package skeleton

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"maps"
	"path"
	"slices"
	"strings"
)

// value: where the desktop app reads the question of each call that asks: one generated file of its composition.
const QuestionsFile = "app/desktop/src/composition/questions.generated.ts"

func (o Offer) refused() []string {
	if o.Refuses == nil {
		return nil
	}
	return *o.Refuses
}

func declared(expr ast.Expr) bool {
	switch e := expr.(type) {
	case *ast.IndexExpr:
		return typeName(e.X) == "Declaration"
	case *ast.IndexListExpr:
		return typeName(e.X) == "Declaration"
	}
	return typeName(expr) == "Declaration"
}

// value: the failures each call names in its declaration in Go, by the name of the call, wherever the code says them
// plainly: a `Declaration` whose `Name` is a text and whose `Errors` lists failures by name, each a `Mode` whose
// `Code` is a text, of its own package or of a package named once. A failure named in any other way is not read.
func (t Tree) namedErrors() map[string][]string {
	type said struct {
		dir, call string
		errors    []ast.Expr
	}
	modes := map[string]map[string]string{}
	qualified := map[string][]string{}
	var calls []said
	for _, file := range t.zoneFiles(isGo) {
		if t.proof(file) {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		parsed, err := parser.ParseFile(token.NewFileSet(), file, raw, parser.SkipObjectResolution)
		if err != nil {
			continue
		}
		dir := path.Dir(file)
		ast.Inspect(parsed, func(node ast.Node) bool {
			switch n := node.(type) {
			case *ast.ValueSpec:
				for i, name := range n.Names {
					lit, is := valueAt(n.Values, i).(*ast.CompositeLit)
					if !is || typeName(lit.Type) != "Mode" {
						continue
					}
					if code, coded := writtenText(keyed(lit, "Code")); coded {
						if modes[dir] == nil {
							modes[dir] = map[string]string{}
						}
						modes[dir][name.Name] = code
						qualified[path.Base(dir)+"."+name.Name] = append(qualified[path.Base(dir)+"."+name.Name], code)
					}
				}
			case *ast.CompositeLit:
				if !declared(n.Type) {
					return true
				}
				name, named := writtenText(keyed(n, "Name"))
				listed, is := keyed(n, "Errors").(*ast.CompositeLit)
				if named && is {
					calls = append(calls, said{dir: dir, call: name, errors: listed.Elts})
				}
			}
			return true
		})
	}
	named := map[string][]string{}
	for _, c := range calls {
		for _, expr := range c.errors {
			switch e := expr.(type) {
			case *ast.Ident:
				if code, known := modes[c.dir][e.Name]; known {
					named[c.call] = append(named[c.call], code)
				}
			case *ast.SelectorExpr:
				if codes := qualified[typeName(e.X)+"."+e.Sel.Name]; len(codes) == 1 {
					named[c.call] = append(named[c.call], codes[0])
				}
			}
		}
	}
	return named
}

func valueAt(values []ast.Expr, i int) ast.Expr {
	if i < len(values) {
		return values[i]
	}
	return nil
}

func keyed(lit *ast.CompositeLit, key string) ast.Expr {
	for _, elt := range lit.Elts {
		if pair, is := elt.(*ast.KeyValueExpr); is && typeName(pair.Key) == key {
			return pair.Value
		}
	}
	return nil
}

// value: the question of every call that asks, by the name of the call, whoever declares it.
func (t Tree) Questions() map[string]Question {
	questions := map[string]Question{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Question != nil {
					questions[c.Call] = *c.Question
				}
			}
			continue
		}
		maps.Copy(questions, brick.Publishes.Questions)
	}
	return questions
}

func scriptText(text string) string {
	if strings.Contains(text, "'") {
		return `"` + strings.ReplaceAll(text, `"`, `\"`) + `"`
	}
	return "'" + text + "'"
}

// value: the file the desktop app reads the questions from, written from the declarations: a face writes no question
// of its own.
func QuestionsScript(t Tree) string {
	var b strings.Builder
	b.WriteString("import type { Question } from '@spwn/extension';\n\n")
	b.WriteString("/** The question each call that asks says before it runs, by the name of the call; written by `make skeleton-generate` from the declarations. */\n")
	b.WriteString("export const questions: Readonly<Record<string, Question>> = {\n")
	questions := t.Questions()
	for _, name := range slices.Sorted(maps.Keys(questions)) {
		question := questions[name]
		fmt.Fprintf(&b, "    '%s': {\n        detail: %s,\n        loses: %s,\n        title: %s,\n    },\n", name, scriptText(question.Detail), scriptText(question.Loses), scriptText(question.Title))
	}
	b.WriteString("};\n")
	return b.String()
}
