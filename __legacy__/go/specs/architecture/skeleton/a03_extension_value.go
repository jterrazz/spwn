package skeleton

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"slices"
	"strings"
)

var ruleA03 = Rule{ID: "A-03", Name: "an extension exports one value", Protects: "everything an extension adds to a program is the value its `extension.go` answers, so one file says what it is", Check: Tree.extensionValue}

func (t Tree) extensionValue() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		var exported []string
		for _, entry := range t.entries(brickPath) {
			name := brickPath + "/" + entry.Name()
			if entry.IsDir() || !isGo(name) || strings.HasSuffix(name, "_test.go") {
				continue
			}
			raw, _ := fs.ReadFile(t.FS, name)
			parsed, err := parser.ParseFile(token.NewFileSet(), name, raw, parser.SkipObjectResolution)
			if err != nil {
				v = append(v, name+": unreadable: "+err.Error())
				continue
			}
			for _, declared := range parsed.Decls {
				switch declared := declared.(type) {
				case *ast.FuncDecl:
					if declared.Name.IsExported() && declared.Recv == nil {
						exported = append(exported, declared.Name.Name)
					}
				case *ast.GenDecl:
					for _, spec := range declared.Specs {
						switch spec := spec.(type) {
						case *ast.TypeSpec:
							if spec.Name.IsExported() {
								exported = append(exported, spec.Name.Name)
							}
						case *ast.ValueSpec:
							for _, name := range spec.Names {
								if name.IsExported() {
									exported = append(exported, name.Name)
								}
							}
						}
					}
				}
			}
		}
		if !slices.Equal(exported, []string{"Extension"}) {
			v = append(v, fmt.Sprintf("%s: exports %v: an extension exports one value, the `Extension` of its extension.go", brickPath, exported))
		}
	}
	return v
}
