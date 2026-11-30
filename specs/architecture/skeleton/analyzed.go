package skeleton

import (
	"fmt"
	"go/ast"
	"go/importer"
	"go/parser"
	"go/token"
	"go/types"
	"io/fs"
	"maps"
	"path"
	"slices"
	"strings"
	"sync"

	"golang.org/x/tools/go/analysis"
	"spwn.sh/primitives/quality"
	"spwn.sh/specs/architecture/skeleton/analyzers"
)

// value: the file of the debts the rules still owe, in the folder of these laws.
const baseline = "baseline.txt"

// invariant: a code rule is an analyzer, written once for the linter and run here over the same files: every folder of
// Go is one package, its files parsed with their comments, and its findings are one line each, the file and the line
// first. Only the analyzer that reads types has them: the packages of this module are type-checked from this tree,
// the standard library from its source, and what else is imported answers as an empty package.
func (t Tree) analyzed(a *analysis.Analyzer, typed bool) []string {
	fset := placed
	groups := map[string][]*ast.File{}
	for _, file := range t.codeFiles() {
		raw, err := fs.ReadFile(t.FS, file)
		if err != nil {
			continue
		}
		parsed, err := parser.ParseFile(fset, file, raw, parser.ParseComments)
		if err != nil {
			continue
		}
		key := path.Dir(file) + " " + parsed.Name.Name
		groups[key] = append(groups[key], parsed)
	}
	imports := &treeImporter{tree: t, fset: fset, std: standard, made: map[string]*types.Package{}}
	var v []string
	for _, key := range slices.Sorted(maps.Keys(groups)) {
		dir, name, _ := strings.Cut(key, " ")
		pass := &analysis.Pass{Analyzer: a, Fset: fset, Files: groups[key], Pkg: types.NewPackage(dir, name), ResultOf: map[*analysis.Analyzer]any{}}
		if typed {
			pass.TypesInfo = &types.Info{Types: map[ast.Expr]types.TypeAndValue{}, Defs: map[*ast.Ident]types.Object{}, Uses: map[*ast.Ident]types.Object{}}
			config := types.Config{Importer: imports, Error: func(error) {}}
			pass.Pkg, _ = config.Check(dir, fset, groups[key], pass.TypesInfo)
		}
		pass.Report = func(d analysis.Diagnostic) {
			at := fset.Position(d.Pos)
			v = append(v, fmt.Sprintf("%s:%d: %s", at.Filename, at.Line, d.Message))
		}
		if _, err := a.Run(pass); err != nil {
			v = append(v, fmt.Sprintf("%s: %s failed: %v", dir, a.Name, err))
		}
	}
	return v
}

// invariant: the standard library is type-checked from its source once per process, and every analysis shares it: it
// does not change under a run, and every analysis parses into the one file set that places it, so a position of the
// standard library reads the same in each. A type-check from source is not safe to share at once, so one import runs
// at a time.
var (
	placed   = token.NewFileSet()
	standard = &serial{from: importer.ForCompiler(placed, "source", nil)}
)

type serial struct {
	mu   sync.Mutex
	from types.Importer
}

func (s *serial) Import(imported string) (*types.Package, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.from.Import(imported)
}

type treeImporter struct {
	tree Tree
	fset *token.FileSet
	std  types.Importer
	made map[string]*types.Package
}

func (i *treeImporter) Import(imported string) (*types.Package, error) {
	if made, done := i.made[imported]; done {
		return made, nil
	}
	dir, ours := local(imported)
	first, _, _ := strings.Cut(imported, "/")
	switch {
	case ours:
		empty := types.NewPackage(imported, path.Base(imported))
		i.made[imported] = empty
		var files []*ast.File
		for _, entry := range i.tree.entries(dir) {
			if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".go") || strings.HasSuffix(entry.Name(), "_test.go") {
				continue
			}
			raw, err := fs.ReadFile(i.tree.FS, dir+"/"+entry.Name())
			if err != nil {
				continue
			}
			if parsed, err := parser.ParseFile(i.fset, dir+"/"+entry.Name(), raw, 0); err == nil {
				files = append(files, parsed)
			}
		}
		if len(files) == 0 {
			empty.MarkComplete()
			return empty, nil
		}
		config := types.Config{Importer: i, Error: func(error) {}}
		made, _ := config.Check(imported, i.fset, files, nil)
		i.made[imported] = made
		return made, nil
	case strings.Contains(first, "."):
		empty := types.NewPackage(imported, path.Base(imported))
		empty.MarkComplete()
		i.made[imported] = empty
		return empty, nil
	}
	made, err := i.std.Import(imported)
	if err == nil {
		i.made[imported] = made
	}
	return made, err
}

// value: what a rule says once the debts the baseline of these laws names are held; the laws that hold no baseline owe
// nothing.
func (t Tree) owed(id string, said []string) []string {
	raw, _ := fs.ReadFile(t.FS, path.Join(t.Product.Laws, baseline))
	debts, err := quality.Owed(string(raw))
	if err != nil {
		return append(said, baseline+": "+err.Error())
	}
	return debts.Settle(id, said)
}

// value: what an analyzer says of the tree, once the debts of its rule are held.
func (t Tree) judged(a *analysis.Analyzer, typed bool) []string {
	return t.owed(analyzers.ID(a), t.analyzed(a, typed))
}

// value: every Go file the linter reads: all of each folder of the code, the zones' and `specs`, and these laws; no
// folder is left out because the migration map lists it, since what the map lists is still code the linter reads.
func (t Tree) codeFiles() []string {
	roots := map[string]bool{"specs": true}
	for _, zone := range t.zonePaths() {
		first, _, _ := strings.Cut(zone, "/")
		roots[first] = true
	}
	roots[t.Product.Laws] = true
	var files []string
	for _, root := range slices.Sorted(maps.Keys(roots)) {
		_ = fs.WalkDir(t.FS, root, func(name string, entry fs.DirEntry, err error) error {
			switch {
			case err != nil:
			case entry.IsDir() && artefact(name):
				return fs.SkipDir
			case !entry.IsDir() && isGo(name) && !artefact(name):
				files = append(files, name)
			}
			return nil
		})
	}
	return slices.Compact(slices.Sorted(slices.Values(files)))
}
