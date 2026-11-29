package skeleton

import (
	"fmt"
	"maps"
	"path"
	"reflect"
	"slices"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/plugin"
)

// value: the one page that says which living extension uses which concept of the API, and which plugin of the store
// writes which contribution point of the manifest.
const CoveragePage = "docs/reference/api-coverage.md"

// value: one concept of the API, and the living extensions that use it, in the order they were given.
type Covered struct {
	Concept string
	By      []string
}

// value: the fields of an extension that are no concept: what it is called, and what an outline says in the place of
// everything.
var unconcerned = []string{"Name", "Summary", "Outline"}

// invariant: the concepts are read from the API itself, never listed here: each field of `extension.Extension` that
// an extension fills, a grant counting once per grant the API knows. A field added to the API is a row the day it is
// added, and a row no living extension fills is a concept nothing proves.
func Coverage(living []extension.Extension) []Covered {
	var covered []Covered
	shape := reflect.TypeFor[extension.Extension]()
	for i := range shape.NumField() {
		field := shape.Field(i)
		if slices.Contains(unconcerned, field.Name) {
			continue
		}
		if field.Type == reflect.TypeFor[[]extension.Grant]() {
			for _, grant := range host.Grants {
				row := Covered{Concept: "Grant `" + string(grant) + "`"}
				for _, e := range living {
					if slices.Contains(e.Grants, grant) {
						row.By = append(row.By, e.Name)
					}
				}
				covered = append(covered, row)
			}
			continue
		}
		row := Covered{Concept: field.Name}
		if field.Type.Kind() == reflect.Slice {
			row.Concept = field.Type.Elem().Name()
		}
		for _, e := range living {
			given := reflect.ValueOf(e).Field(i)
			if section, isSection := given.Interface().(extension.Section); isSection {
				given = reflect.ValueOf(section.Keys)
			}
			if given.Kind() == reflect.Slice && given.Len() > 0 {
				row.By = append(row.By, e.Name)
			}
		}
		covered = append(covered, row)
	}
	return covered
}

// value: the keys of a manifest that say which plugin it is, and are no contribution point.
var identity = []string{"manifest", "kind", "name", "summary"}

// value: every contribution point under a type of the manifest, by its path of keys, with the plugins whose value
// fills it: a key of the manifest, and each key of what it holds, as deep as the manifest goes.
func points(shape reflect.Type, prefix string, filled map[string][]reflect.Value) []Covered {
	var covered []Covered
	for i := range shape.NumField() {
		key := shape.Field(i).Tag.Get("yaml")
		if prefix == "" && slices.Contains(identity, key) {
			continue
		}
		row := Covered{Concept: prefix + key}
		inside := map[string][]reflect.Value{}
		for name, values := range filled {
			for _, value := range values {
				given := value.Field(i)
				if given.IsZero() || given.Kind() == reflect.Slice && given.Len() == 0 {
					continue
				}
				if !slices.Contains(row.By, name) {
					row.By = append(row.By, name)
				}
				switch {
				case given.Kind() == reflect.Pointer && given.Elem().Kind() == reflect.Struct:
					inside[name] = append(inside[name], given.Elem())
				case given.Kind() == reflect.Slice && given.Type().Elem().Kind() == reflect.Struct:
					for j := range given.Len() {
						inside[name] = append(inside[name], given.Index(j))
					}
				}
			}
		}
		slices.Sort(row.By)
		covered = append(covered, row)
		held := shape.Field(i).Type
		if held.Kind() == reflect.Pointer || held.Kind() == reflect.Slice {
			held = held.Elem()
		}
		if held.Kind() == reflect.Struct {
			covered = append(covered, points(held, row.Concept+".", inside)...)
		}
	}
	return covered
}

// invariant: the contribution points are read from the plugin API itself, never listed here: each key of
// `plugin.Manifest` and of what it holds, the keys that say which plugin it is excepted. A key added to the API is a
// row the day it is added, and a row no plugin fills is a key nothing proves.
func PluginCoverage(manifests map[string]plugin.Manifest) []Covered {
	filled := map[string][]reflect.Value{}
	for name, manifest := range manifests {
		filled[name] = []reflect.Value{reflect.ValueOf(manifest)}
	}
	return points(reflect.TypeFor[plugin.Manifest](), "", filled)
}

// value: the manifest of every plugin of the store, by its name; a document that is no manifest is an error.
func (t Tree) Manifests() (map[string]plugin.Manifest, error) {
	manifests := map[string]plugin.Manifest{}
	for _, pluginPath := range t.pluginPaths() {
		manifest, err := t.manifest(pluginPath)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", pluginPath, err)
		}
		manifests[path.Base(pluginPath)] = manifest
	}
	return manifests, nil
}

// value: the table of a coverage: one row per thing an API holds, one column per user of it, and how many use it.
func covering(covered []Covered, users []string) (string, int) {
	head := []string{"Point"}
	for _, user := range users {
		head = append(head, "`"+user+"`")
	}
	head = append(head, "Used by")
	var rows [][]string
	unused := 0
	for _, point := range covered {
		row := []string{"`" + point.Concept + "`"}
		for _, user := range users {
			if slices.Contains(point.By, user) {
				row = append(row, "yes")
			} else {
				row = append(row, "")
			}
		}
		if len(point.By) == 0 {
			unused++
		}
		rows = append(rows, append(row, fmt.Sprint(len(point.By))))
	}
	return table(head, rows), unused
}

// value: the page of the coverage: one row per concept, one column per living extension, and the count; then the
// same for the manifest, one row per contribution point and one column per plugin of the store.
func CoverageOf(living []extension.Extension, manifests map[string]plugin.Manifest) string {
	var b strings.Builder
	b.WriteString("# The coverage of the two APIs\n\nGenerated by `make skeleton-generate` from `core/extension` and the extensions the program lists, and from `core/plugin` and the plugins of the store; never edited by hand.\n\n")
	b.WriteString("## The API of extensions\n\n")
	b.WriteString("Every concept of the API is a field of `extension.Extension`, and each one is used by at least one living extension: a concept nothing uses is a concept nothing proves, and a test fails on it. The specimen of the proofs gives one of everything and does not count; neither does an outline, which gives names alone.\n\n")
	b.WriteString(extensionCoverage(living))
	b.WriteString("\n## The manifest of a plugin\n\n")
	b.WriteString("Every contribution point is a key of `plugin.Manifest` or of what it holds, and each one is written by at least one plugin of the store: a key nothing writes is a key nothing proves, and a test fails on it. The keys that say which plugin it is, `manifest`, `kind`, `name` and `summary`, are no contribution point.\n\n")
	plugins := slices.Sorted(maps.Keys(manifests))
	covered := PluginCoverage(manifests)
	drawn, unused := covering(covered, plugins)
	b.WriteString(drawn)
	fmt.Fprintf(&b, "\n%d contribution points, %d plugins, %d contribution points no plugin uses.\n", len(covered), len(plugins), unused)
	return b.String()
}

func extensionCoverage(living []extension.Extension) string {
	var b strings.Builder
	head := []string{"Concept"}
	for _, e := range living {
		head = append(head, "`"+e.Name+"`")
	}
	head = append(head, "Used by")
	var rows [][]string
	covered := Coverage(living)
	unused := 0
	for _, concept := range covered {
		row := []string{concept.Concept}
		if !strings.Contains(concept.Concept, "`") {
			row[0] = "`" + concept.Concept + "`"
		}
		for _, e := range living {
			if slices.Contains(concept.By, e.Name) {
				row = append(row, "yes")
			} else {
				row = append(row, "")
			}
		}
		if len(concept.By) == 0 {
			unused++
		}
		rows = append(rows, append(row, fmt.Sprint(len(concept.By))))
	}
	b.WriteString(table(head, rows))
	fmt.Fprintf(&b, "\n%d concepts, %d living extensions, %d concepts no living extension uses.\n", len(covered), len(living), unused)
	return b.String()
}
