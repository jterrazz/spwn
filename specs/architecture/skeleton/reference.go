package skeleton

import (
	"bytes"
	"fmt"
	"go/ast"
	"go/parser"
	"go/printer"
	"go/token"
	"io/fs"
	"path"
	"reflect"
	"strconv"
	"strings"
)

// value: what a comment of the API says, as a sentence of a page: the words after its mark, on one line.
func words(groups ...*ast.CommentGroup) string {
	for _, group := range groups {
		if group == nil {
			continue
		}
		text := strings.Join(strings.Fields(group.Text()), " ")
		for _, mark := range []string{"value: ", "invariant: "} {
			text = strings.TrimPrefix(text, mark)
		}
		if text != "" {
			return strings.ToUpper(text[:1]) + text[1:]
		}
	}
	return ""
}

// value: a declaration as Go writes it, on one line.
func written(files *token.FileSet, node any) string {
	var b bytes.Buffer
	_ = (&printer.Config{Mode: printer.UseSpaces, Tabwidth: 4}).Fprint(&b, files, node)
	return strings.Join(strings.Fields(b.String()), " ")
}

// value: the name of the type a field holds one or several of; empty for a type of another folder.
func held(expr ast.Expr) string {
	switch expr := expr.(type) {
	case *ast.ArrayType:
		return held(expr.Elt)
	case *ast.StarExpr:
		return held(expr.X)
	case *ast.Ident:
		return expr.Name
	}
	return ""
}

// value: the name a field is written by: its key in a document when it has one, its name in Go otherwise.
func keyOf(field *ast.Field, name string) string {
	if field.Tag == nil {
		return name
	}
	tag := reflect.StructTag(strings.Trim(field.Tag.Value, "`"))
	for _, format := range []string{"yaml", "json"} {
		if key, _, _ := strings.Cut(tag.Get(format), ","); key != "" {
			return key
		}
	}
	return name
}

// value: the files of Go a folder holds itself, its proofs excepted.
func sources(fsys fs.FS, folder string) []string {
	var names []string
	entries, _ := fs.ReadDir(fsys, folder)
	for _, entry := range entries {
		if name := folder + "/" + entry.Name(); !entry.IsDir() && isGo(name) && !strings.HasSuffix(name, "_test.go") {
			names = append(names, name)
		}
	}
	return names
}

// value: the page of one API, written from its code alone: its number, the type everything hangs from with one row
// per field, then every other exported type, constant and function, each with what its comment says.
// invariant: nothing on the page is written by hand: a field with no comment says what the type it holds says.
func Reference(fsys fs.FS, exposed Exposed) (string, error) {
	files := token.NewFileSet()
	var parsed []*ast.File
	said := map[string]string{}
	for _, name := range sources(fsys, exposed.Folder) {
		raw, err := fs.ReadFile(fsys, name)
		if err != nil {
			return "", err
		}
		file, err := parser.ParseFile(files, name, raw, parser.ParseComments|parser.SkipObjectResolution)
		if err != nil {
			return "", err
		}
		parsed = append(parsed, file)
		for _, declaration := range file.Decls {
			if general, isGeneral := declaration.(*ast.GenDecl); isGeneral && general.Tok == token.TYPE {
				for _, spec := range general.Specs {
					spec := spec.(*ast.TypeSpec)
					said[spec.Name.Name] = words(spec.Doc, general.Doc)
				}
			}
		}
	}
	rows := func(fields *ast.FieldList) [][]string {
		var rows [][]string
		for _, field := range fields.List {
			says := words(field.Doc, field.Comment)
			if says == "" {
				says = said[held(field.Type)]
			}
			for _, name := range field.Names {
				if name.IsExported() {
					rows = append(rows, []string{"`" + keyOf(field, name.Name) + "`", "`" + written(files, field.Type) + "`", says})
				}
			}
		}
		return rows
	}
	fields := []string{"Name", "Type", "What it is"}
	aliased := func(file *ast.File, spec *ast.TypeSpec) string {
		selector, isSelector := spec.Type.(*ast.SelectorExpr)
		if !spec.Assign.IsValid() || !isSelector {
			return ""
		}
		for _, imported := range file.Imports {
			importPath, _ := strconv.Unquote(imported.Path.Value)
			folder, isLocal := local(importPath)
			if !isLocal || path.Base(folder) != held(selector.X) {
				continue
			}
			for _, name := range sources(fsys, folder) {
				raw, _ := fs.ReadFile(fsys, name)
				other, err := parser.ParseFile(files, name, raw, parser.ParseComments|parser.SkipObjectResolution)
				if err != nil {
					continue
				}
				for _, declaration := range other.Decls {
					general, isGeneral := declaration.(*ast.GenDecl)
					if !isGeneral || general.Tok != token.TYPE {
						continue
					}
					for _, target := range general.Specs {
						target := target.(*ast.TypeSpec)
						if structure, isStruct := target.Type.(*ast.StructType); isStruct && target.Name.Name == selector.Sel.Name {
							return "\n" + table(fields, rows(structure.Fields))
						}
					}
				}
			}
		}
		return ""
	}
	shape := func(file *ast.File, spec *ast.TypeSpec) string {
		switch shape := spec.Type.(type) {
		case *ast.StructType:
			return table(fields, rows(shape.Fields))
		case *ast.InterfaceType:
			return table([]string{"Method", "Type", "What holds"}, rows(shape.Methods))
		}
		spec.Doc, spec.Comment = nil, nil
		return "```go\ntype " + written(files, spec) + "\n```\n" + aliased(file, spec)
	}
	var root, types, constants, functions strings.Builder
	var values [][]string
	for _, file := range parsed {
		for _, declaration := range file.Decls {
			switch declaration := declaration.(type) {
			case *ast.FuncDecl:
				name := declaration.Name.Name
				if declaration.Recv != nil {
					name = held(declaration.Recv.List[0].Type) + "." + name
				}
				if !declaration.Name.IsExported() || !ast.IsExported(strings.Split(name, ".")[0]) {
					continue
				}
				says := words(declaration.Doc)
				declaration.Body, declaration.Doc = nil, nil
				fmt.Fprintf(&functions, "\n### %s\n\n", name)
				if says != "" {
					functions.WriteString(says + "\n\n")
				}
				functions.WriteString("```go\n" + written(files, declaration) + "\n```\n")
			case *ast.GenDecl:
				for _, spec := range declaration.Specs {
					switch spec := spec.(type) {
					case *ast.TypeSpec:
						if _, described := spec.Type.(*ast.StructType); !spec.Name.IsExported() || described && exposed.Document != nil {
							continue
						}
						into := &types
						if spec.Name.Name == exposed.Root {
							into = &root
						} else {
							fmt.Fprintf(into, "\n### %s\n\n", spec.Name.Name)
						}
						if says := said[spec.Name.Name]; says != "" {
							into.WriteString(says + "\n\n")
						}
						into.WriteString(shape(file, spec))
					case *ast.ValueSpec:
						for i, name := range spec.Names {
							if !name.IsExported() || declaration.Tok != token.CONST {
								continue
							}
							value := ""
							if i < len(spec.Values) {
								value = "`" + written(files, spec.Values[i]) + "`"
							}
							values = append(values, []string{"`" + name.Name + "`", value, words(spec.Doc, spec.Comment, declaration.Doc)})
						}
					}
				}
			}
		}
	}
	if len(values) > 0 {
		constants.WriteString(table([]string{"Constant", "Value", "What it is"}, values))
	}
	if exposed.Document != nil {
		root.WriteString(Keys(exposed.Document))
	}
	var b strings.Builder
	fmt.Fprintf(&b, "# %s\n\nGenerated by `make skeleton-generate` from the code of `%s`; never edited by hand.\n\n%s\n\n", exposed.Title, exposed.Folder, exposed.Opens)
	fmt.Fprintf(&b, "This is the number %d of this API. Its exported surface is committed in `%s/api.txt`, and a change of it without the number raised fails.\n", exposed.Number, exposed.Folder)
	for _, section := range []struct{ title, body string }{
		{exposed.Root, root.String()},
		{"The other types", types.String()},
		{"The constants", constants.String()},
		{"The functions", functions.String()},
	} {
		if section.body != "" {
			fmt.Fprintf(&b, "\n## %s\n\n%s", section.title, strings.TrimPrefix(section.body, "\n"))
		}
	}
	return b.String(), nil
}
