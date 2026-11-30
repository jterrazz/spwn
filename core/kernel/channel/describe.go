package channel

import (
	"encoding/json"
	"reflect"
	"slices"
	"strings"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/schema"
)

// value: one channel as two builds compare it: one family of calls, every document it reads and answers, the
// failures it may answer, the channels it needs, and whether a difference in it refuses the whole link.
type Description struct {
	Channel string   `json:"channel"`
	Guard   bool     `json:"guard"`
	Needs   []string `json:"needs"`
	Calls   []Call   `json:"calls"`
}

// value: one call of a channel, as what crosses between two builds: its name, the document it reads and the one it
// answers, the codes it may fail with, whether it asks before it runs and whether it answers again at each change.
type Call struct {
	Name     string       `json:"name"`
	Reads    schema.Shape `json:"reads"`
	Answers  schema.Shape `json:"answers"`
	Fails    []string     `json:"fails"`
	Confirms bool         `json:"confirms"`
	Watches  bool         `json:"watches"`
}

// invariant: a channel is declared by nobody: one is taken from each family of the calls a program composed, so a
// family a program adds has a channel without a line written. A guard is named by what composes the program; a
// channel needs another when one of its documents holds a document that one other family alone reads or answers: a
// document several families answer is a word they share, owned by none.
func Of(calls []call.Meta, guards []string) []Description {
	families := map[string][]call.Meta{}
	for _, meta := range calls {
		families[meta.Brick()] = append(families[meta.Brick()], meta)
	}
	owners := map[reflect.Type][]string{}
	for family, metas := range families {
		for _, meta := range metas {
			for _, document := range []reflect.Type{meta.Reads, meta.Answers} {
				if t := named(document); t != nil && !kernel(t) && !slices.Contains(owners[t], family) {
					owners[t] = append(owners[t], family)
				}
			}
		}
	}
	var described []Description
	for _, family := range sorted(families) {
		d := Description{Channel: family, Guard: slices.Contains(guards, family), Needs: []string{}}
		held := map[reflect.Type]bool{}
		for _, meta := range families[family] {
			fails := []string{}
			for _, mode := range meta.Errors {
				fails = append(fails, string(mode.Code))
			}
			slices.Sort(fails)
			d.Calls = append(d.Calls, Call{Name: meta.Name, Reads: shapeOf(meta.Reads, nil), Answers: shapeOf(meta.Answers, nil), Fails: fails, Confirms: meta.Confirms, Watches: meta.Watch})
			holds(meta.Reads, held)
			holds(meta.Answers, held)
		}
		for t := range held {
			if owner := owners[t]; len(owner) == 1 && owner[0] != family && !slices.Contains(d.Needs, owner[0]) {
				d.Needs = append(d.Needs, owner[0])
			}
		}
		slices.Sort(d.Needs)
		slices.SortFunc(d.Calls, func(a, b Call) int { return strings.Compare(a.Name, b.Name) })
		described = append(described, d)
	}
	return described
}

func sorted[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for key := range m {
		keys = append(keys, key)
	}
	slices.Sort(keys)
	return keys
}

// value: the named document a type is, once its pointer, list or map is opened; nil for a type with no name.
func named(t reflect.Type) reflect.Type {
	for t != nil && (t.Kind() == reflect.Pointer || t.Kind() == reflect.Slice || t.Kind() == reflect.Array || t.Kind() == reflect.Map) {
		t = t.Elem()
	}
	if t == nil || t.Name() == "" || t.PkgPath() == "" {
		return nil
	}
	return t
}

var vocabulary = reflect.TypeFor[schema.Shape]().PkgPath()

// invariant: a document of the kernel is the vocabulary every channel speaks, owned by no channel, so no channel needs
// another for speaking it; the proofs of the kernel declare their documents in its folder, and those are owned.
func kernel(t reflect.Type) bool {
	return strings.HasPrefix(t.PkgPath(), vocabulary[:strings.LastIndex(vocabulary, "/")+1]) && !strings.HasSuffix(t.PkgPath(), "_test")
}

func holds(t reflect.Type, held map[reflect.Type]bool) {
	if t == nil {
		return
	}
	switch t.Kind() {
	case reflect.Pointer, reflect.Slice, reflect.Array, reflect.Map:
		holds(t.Elem(), held)
		return
	}
	if t.Name() != "" && t.PkgPath() != "" {
		if held[t] {
			return
		}
		held[t] = true
	}
	if t.Kind() == reflect.Struct {
		for i := range t.NumField() {
			holds(t.Field(i).Type, held)
		}
	}
}

var (
	raw     = reflect.TypeFor[json.RawMessage]()
	instant = reflect.TypeFor[time.Time]()
)

// invariant: a document is described by what its JSON carries, never by its Go: a field by the name its `json` tag
// gives, absent when it is `omitempty` or a pointer, the order of the keys and the names of the types left out.
func shapeOf(t reflect.Type, seen []reflect.Type) schema.Shape {
	switch {
	case t == raw:
		return schema.Shape{Form: "any"}
	case t == instant:
		return schema.Shape{Form: "text", Limits: []schema.Limit{{Rule: "instant"}}}
	}
	switch t.Kind() {
	case reflect.Pointer:
		return shapeOf(t.Elem(), seen)
	case reflect.String:
		return schema.Shape{Form: "text"}
	case reflect.Bool:
		return schema.Shape{Form: "yes-or-no"}
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint16, reflect.Uint32, reflect.Uint64, reflect.Float32, reflect.Float64:
		return schema.Shape{Form: "number"}
	case reflect.Slice, reflect.Array:
		if t.Elem().Kind() == reflect.Uint8 {
			return schema.Shape{Form: "text", Limits: []schema.Limit{{Rule: "bytes"}}}
		}
		of := shapeOf(t.Elem(), seen)
		return schema.Shape{Form: "list", Of: &of}
	case reflect.Map:
		of := shapeOf(t.Elem(), seen)
		return schema.Shape{Form: "map", Of: &of}
	case reflect.Interface:
		return schema.Shape{Form: "kinded", Limits: []schema.Limit{{Rule: "one-of", Pattern: t.Name()}}}
	case reflect.Struct:
		if slices.Contains(seen, t) {
			return schema.Shape{Form: "object", Limits: []schema.Limit{{Rule: "again", Pattern: t.Name()}}}
		}
		shape := schema.Shape{Form: "object"}
		fields(t, append(seen, t), &shape)
		slices.SortFunc(shape.Fields, func(a, b schema.Field) int { return strings.Compare(a.Key, b.Key) })
		return shape
	}
	return schema.Shape{Form: t.Kind().String()}
}

func fields(t reflect.Type, seen []reflect.Type, shape *schema.Shape) {
	for i := range t.NumField() {
		field := t.Field(i)
		name, options, _ := strings.Cut(field.Tag.Get("json"), ",")
		switch {
		case name == "-" || (!field.IsExported() && !field.Anonymous):
			continue
		case field.Anonymous && name == "" && field.Type.Kind() == reflect.Struct:
			fields(field.Type, seen, shape)
			continue
		case name == "":
			name = field.Name
		}
		presence := schema.Always
		if strings.Contains(options, "omitempty") || strings.Contains(options, "omitzero") || field.Type.Kind() == reflect.Pointer {
			presence = schema.Sometimes
		}
		shape.Fields = append(shape.Fields, schema.Field{Key: name, Shape: shapeOf(field.Type, seen), Presence: presence})
	}
}
