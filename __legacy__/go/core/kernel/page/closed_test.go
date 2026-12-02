package page_test

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"reflect"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/page"
)

// invariant: the closed lists are the whole of what the source declares: every constant of a named text is a word of
// its list, every type that answers an interface's own word method is one of its variants, and nothing else is.
func TestEveryClosedListIsDeclaredWhole(t *testing.T) {
	files, err := parser.ParseDir(token.NewFileSet(), ".", func(f fs.FileInfo) bool { return !strings.HasSuffix(f.Name(), "_test.go") }, 0)
	if err != nil {
		t.Fatal(err)
	}
	words, variants := map[string][]string{}, map[string][]string{}
	var interfaces []string
	for _, file := range files["page"].Files {
		for _, declared := range file.Decls {
			switch d := declared.(type) {
			case *ast.GenDecl:
				for _, spec := range d.Specs {
					if typed, ok := spec.(*ast.TypeSpec); ok {
						if _, isInterface := typed.Type.(*ast.InterfaceType); isInterface {
							interfaces = append(interfaces, typed.Name.Name)
						}
					}
					if value, ok := spec.(*ast.ValueSpec); ok && d.Tok == token.CONST && value.Type != nil {
						named := value.Type.(*ast.Ident).Name
						for _, v := range value.Values {
							words[named] = append(words[named], strings.Trim(v.(*ast.BasicLit).Value, `"`))
						}
					}
				}
			case *ast.FuncDecl:
				if d.Recv != nil && len(d.Recv.List) == 1 && !d.Name.IsExported() && d.Type.Params.NumFields() == 0 && d.Type.Results.NumFields() == 1 {
					if receiver, ok := d.Recv.List[0].Type.(*ast.Ident); ok {
						variants[d.Name.Name] = append(variants[d.Name.Name], receiver.Name)
					}
				}
			}
		}
	}
	listed := map[string]bool{}
	for _, closed := range page.Closed {
		listed[closed.Type.Name()] = true
		if closed.Key == "" {
			if got, want := sorted(closed.Words), sorted(words[closed.Type.Name()]); !slices.Equal(got, want) {
				t.Errorf("%s: the list says %v, and the source declares %v", closed.Type.Name(), got, want)
			}
			continue
		}
		method := closed.Type.Method(0).Name
		if method == "MarshalJSON" {
			method = closed.Type.Method(1).Name
		}
		var named []string
		for _, v := range closed.Variants {
			named = append(named, v.Type.Name())
		}
		if got, want := sorted(named), sorted(variants[method]); !slices.Equal(got, want) {
			t.Errorf("%s: the list holds %v, and the source answers `%s` on %v", closed.Type.Name(), got, method, want)
		}
	}
	for named := range words {
		if !listed[named] {
			t.Errorf("the named text %s has words and no closed list", named)
		}
	}
	for _, named := range interfaces {
		if !listed[named] {
			t.Errorf("the interface %s has no closed list", named)
		}
	}
	for _, kinds := range page.Closed {
		if kinds.Type == reflect.TypeFor[page.Block]() {
			var said []string
			for _, v := range kinds.Variants {
				said = append(said, v.Word)
			}
			if !slices.Equal(sorted(said), sorted(page.Kinds)) {
				t.Errorf("the blocks write %v, and `Kinds` says %v", said, page.Kinds)
			}
		}
	}
}

func sorted(s []string) []string {
	return slices.Sorted(slices.Values(s))
}
