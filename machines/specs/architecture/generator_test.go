package architecture_test

import (
	"fmt"
	"go/ast"
	"go/constant"
	"os"
	"slices"
	"strings"
	"testing"
)

const (
	generatorPkg  = "cmd/generate"
	generatorHome = "apps/engine"
)

// value: what make generate writes outside the engine's own folder, a file
// or a folder: the only paths of another app's tree it may name, and it may
// read one back.
func generatorOutputs() []string {
	return []string{
		"apps/desktop/src-tauri/agents",
		"apps/menubar/stories/pages",
		"docs/reference/footprint.md",
		"packages/api",
		"skills/studio-toolbelt/SKILL.md",
		"specs/usecases/worlds/stories.json",
	}
}

// value: what make generate reads outside the engine's own folder and does
// not write: the world its stories' world is built over. No path under
// apps/ is ever one.
func generatorInputs() []string {
	return []string{"specs/usecases/worlds/two-macs.json"}
}

func within(path, home string) bool {
	return path == home || strings.HasPrefix(path, home+"/")
}

// value: the folders at the root of the tree, by which a string is read as
// a path of it.
func treeTops(root string) []string {
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil
	}
	var tops []string
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") && e.Name() != "node_modules" {
			tops = append(tops, e.Name())
		}
	}
	return tops
}

// value: the paths of the tree a file names: each string that is a path
// from the root, and each run of constant words filepath.Join or path.Join
// is given, joined; a run that climbs out of the tree counts as one.
func namedPaths(f *file, tops []string, each func(n ast.Node, path string)) {
	rooted := func(path string) bool {
		first, _, _ := strings.Cut(path, "/")
		return first == ".." || slices.Contains(tops, first)
	}
	literals(f, func(lit *ast.BasicLit, value string) {
		if strings.Contains(value, "/") && !strings.ContainsAny(value, " \t\n") && rooted(value) {
			each(lit, strings.TrimSuffix(value, "/"))
		}
	})
	ast.Inspect(f.syntax, func(n ast.Node) bool {
		c, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		if sel, ok := c.Fun.(*ast.SelectorExpr); !ok || sel.Sel.Name != "Join" {
			return true
		}
		var run []string
		flush := func() {
			if joined := strings.Join(run, "/"); len(run) > 0 && rooted(joined) {
				each(c, joined)
			}
			run = nil
		}
		for _, arg := range c.Args {
			if tv, ok := f.info.Types[arg]; ok && tv.Value != nil && tv.Value.Kind() == constant.String {
				run = append(run, strings.Trim(constant.StringVal(tv.Value), "/"))
				continue
			}
			flush()
		}
		flush()
		return true
	})
}

// invariant: rule generator-reads-engine-only (ADR-115): the engine's
// generator is machinery below every app, so the only paths of the tree its
// source names are the engine's own, what it writes and the one world it
// reads: a fact an app's source holds reaches it as an engine declaration
// the app reads back generated, never as a file of the app it opens. A
// declared path the generator names no longer is deleted from its list.
func ruleGeneratorReadsEngineOnly(w *world) []finding {
	const name = "generator-reads-engine-only"
	const here = "specs/architecture/generator_test.go"
	var out []finding
	for _, in := range generatorInputs() {
		if within(in, "apps") {
			out = append(out, finding{name, here, fmt.Sprintf("%s is declared as read by the generator: it reads no app's tree, the engine declares the fact and the app reads it generated", in)})
		}
	}
	declared := append(generatorOutputs(), generatorInputs()...)
	named := map[string]bool{}
	tops := treeTops(w.root)
	for _, f := range w.files {
		if f.test || !within(f.pkg, generatorPkg) {
			continue
		}
		namedPaths(f, tops, func(n ast.Node, path string) {
			if within(path, generatorHome) {
				return
			}
			if i := slices.IndexFunc(declared, func(d string) bool { return within(path, d) }); i >= 0 {
				named[declared[i]] = true
				return
			}
			out = append(out, finding{name, f.at(n.Pos()), fmt.Sprintf("the generator names %s, outside %s and what it declares it writes: declare the fact in the engine and generate it for whoever reads it", path, generatorHome)})
		})
	}
	for _, d := range declared {
		if !named[d] {
			out = append(out, finding{name, here, fmt.Sprintf("the generator no longer names %s: delete its line", d)})
		}
	}
	return out
}

func TestGeneratorReadsEngineOnly(t *testing.T)     { judge(t, "GeneratorReadsEngineOnly") }
func TestGeneratorReadsEngineOnlyJoin(t *testing.T) { judge(t, "GeneratorReadsEngineOnlyJoin") }
