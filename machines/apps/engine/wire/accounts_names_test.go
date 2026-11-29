package wire

import (
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

var wordOf = regexp.MustCompile(`[A-Z]+[a-z0-9]*|[a-z0-9]+`)

// value: every word of a Go file outside its imports, lowered: an
// identifier's parts, and the words of its strings and its comments.
func wordsOf(t *testing.T, file string) []string {
	t.Helper()
	f, err := parser.ParseFile(token.NewFileSet(), file, nil, parser.ParseComments|parser.SkipObjectResolution)
	if err != nil {
		t.Fatal(err)
	}
	var texts []string
	ast.Inspect(f, func(n ast.Node) bool {
		switch v := n.(type) {
		case *ast.ImportSpec:
			return false
		case *ast.Ident:
			texts = append(texts, v.Name)
		case *ast.BasicLit:
			texts = append(texts, v.Value)
		}
		return true
	})
	for _, c := range f.Comments {
		texts = append(texts, c.Text())
	}
	var words []string
	for _, text := range texts {
		for _, w := range wordOf.FindAllString(text, -1) {
			words = append(words, strings.ToLower(w))
		}
	}
	return words
}

// invariant: a program Machines signs in is its package's document and
// nothing else: no Go file of the accounts, vault and grants families, nor
// of the two files that hold the documents' keys, says a program's name,
// label or brand. The one program the catalog installs by no package is
// still a row of Go, named here; this list only shrinks.
func TestTheAccountsFamilyNamesNoProgramItSignsIn(t *testing.T) {
	unpackaged := []string{"wrangler"}
	var keys []string
	for _, p := range catalog.LoginPrograms() {
		if slices.Contains(unpackaged, p.Name) {
			continue
		}
		for _, k := range []string{p.Name, p.Label, p.BrandID()} {
			if k = strings.ToLower(k); !slices.Contains(keys, k) {
				keys = append(keys, k)
			}
		}
	}
	if len(keys) == 0 {
		t.Fatal("the catalog's documents sign in no program")
	}
	files := []string{filepath.Join("..", "catalog", "accounts.go"), filepath.Join("..", "catalog", "grants.go")}
	var walk func(dir string)
	walk = func(dir string) {
		entries, err := os.ReadDir(dir)
		if err != nil {
			t.Fatal(err)
		}
		for _, e := range entries {
			switch at := filepath.Join(dir, e.Name()); {
			case e.IsDir():
				walk(at)
			case strings.HasSuffix(at, ".go") && !strings.HasSuffix(at, "_test.go"):
				files = append(files, at)
			}
		}
	}
	for _, family := range []string{"accounts", "vault", "grants"} {
		walk(filepath.Join("..", family))
	}
	if len(files) < 30 {
		t.Fatalf("read %d files of the accounts family; want its model, contract, calls and adapters", len(files))
	}
	for _, file := range files {
		for _, w := range wordsOf(t, file) {
			if slices.Contains(keys, w) {
				t.Errorf("%s says %q, a program of the catalog's documents", file, w)
			}
		}
	}
}
