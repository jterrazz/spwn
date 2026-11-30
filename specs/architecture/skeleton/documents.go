package skeleton

import (
	"bytes"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path"
	"slices"
	"strconv"
	"strings"

	"github.com/santhosh-tekuri/jsonschema/v6"
	"go.yaml.in/yaml/v3"

	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/plugin"
	"spwn.sh/core/plugin/specs/effecttest"
	"spwn.sh/store"
)

// value: the page that lists every property of every described document, with the proofs each owes: which a case
// proves, and which wait.
const SupportPage = "docs/reference/schema-coverage.md"

// value: one document described once: its description, the folder that owns it, the name its files carry, and the
// run of one of its documents on the fake systems, which answers nil when what the document asks is seen there. A
// case that claims the `effect` of a property is judged by that run; a document with no run refuses that claim.
type Described struct {
	Document schema.Described
	Folder   string
	Name     string
	Effects  func(document []byte) error
}

// value: the run the cases of a document are judged by: the one a fixture hands the tree, else the document's own.
func (t Tree) run(d Described) func(document []byte) error {
	if t.Effects != nil {
		return *t.Effects
	}
	return d.Effects
}

// value: every document of the tree that is described on the schema of the kernel; the next ones are the
// Machinefile, then the state the engine keeps.
var Documents = []Described{{Document: plugin.Document, Folder: pluginAPI, Name: "manifest", Effects: effecttest.Run(store.Effects)}}

// value: the committed JSON Schema of the document, generated.
func (d Described) Schema() string { return d.Folder + "/" + d.Name + ".schema.json" }

// value: the cases of the document: each a small document, the refusals it is read with, and what it proves.
func (d Described) Cases() string { return d.Folder + "/specs/schema/" + d.Name + ".cases.yaml" }

// value: the proofs still owed, one a line, as `<kind> <property> <proof>`; the document itself is written `.`.
func (d Described) Pending() string { return d.Folder + "/specs/schema/pending.txt" }

// value: one case: a document as a person would write it, the exact refusals it is read with, none for a document
// that is read whole, and the proofs it claims, each as `<property> <proof>`.
type Case struct {
	Does   string   `yaml:"does"`
	Proves []string `yaml:"proves"`
	Given  string   `yaml:"given"`
	Says   []string `yaml:"says"`
}

func claim(path, obligation string) string {
	if path == "" {
		path = "."
	}
	return path + " " + obligation
}

// value: every proof a document owes, each as a case claims it, in the order of its properties.
func (d Described) Owed() []string {
	var owed []string
	for _, property := range d.Document.Properties() {
		for _, obligation := range property.Owes {
			owed = append(owed, claim(property.Path, obligation))
		}
	}
	return owed
}

// value: the pending list of a document with nothing proved yet: every proof it owes.
func (d Described) AllPending() string {
	var b strings.Builder
	for _, owed := range d.Owed() {
		b.WriteString(d.Document.Named() + " " + owed + "\n")
	}
	return b.String()
}

// value: the account of one document: what it owes, what each case proves, what waits, and everything wrong in it,
// by the check that refuses it.
type ledger struct {
	owed     []string
	proved   map[string]string
	pending  []string
	unowed   []string
	shrunk   []string
	unproved []string
	untrue   []string
}

func (t Tree) cases(d Described) ([]Case, error) {
	raw, err := fs.ReadFile(t.FS, d.Cases())
	if err != nil {
		return nil, nil
	}
	var cases []Case
	decoder := yaml.NewDecoder(strings.NewReader(string(raw)))
	decoder.KnownFields(true)
	if err := decoder.Decode(&cases); err != nil {
		return nil, fmt.Errorf("%s: %w", d.Cases(), err)
	}
	return cases, nil
}

func (t Tree) ledger(d Described) ledger {
	l := ledger{owed: d.Owed(), proved: map[string]string{}}
	properties := map[string]schema.Property{}
	for _, property := range d.Document.Properties() {
		properties[property.Path] = property
	}
	cases, err := t.cases(d)
	if err != nil {
		l.untrue = append(l.untrue, strings.Join(strings.Fields(err.Error()), " "))
	}
	for _, c := range cases {
		root, refusals := d.Document.Judge("entry.yaml", []byte(c.Given))
		if said := refusals.Sentences(); !slices.Equal(said, c.Says) {
			l.untrue = append(l.untrue, fmt.Sprintf("%s: the case %q says %q, and its document is read with %q", d.Cases(), c.Does, c.Says, said))
		}
		if len(c.Proves) == 0 {
			l.untrue = append(l.untrue, fmt.Sprintf("%s: the case %q proves nothing", d.Cases(), c.Does))
		}
		for _, claimed := range c.Proves {
			path, obligation, _ := strings.Cut(claimed, " ")
			property, known := properties[strings.TrimPrefix(path, ".")]
			var faults []string
			switch {
			case !slices.Contains(l.owed, claimed) || !known:
				l.unowed = append(l.unowed, fmt.Sprintf("%s: the case %q proves `%s`, which the document does not owe", d.Cases(), c.Does, claimed))
				continue
			case obligation == schema.OnASystem && t.run(d) == nil:
				faults = []string{"`" + schema.OnASystem + "` is proved by a run on the fake systems, and no run is handed the documents of `" + d.Document.Named() + "` yet"}
			case obligation == schema.OnASystem:
				faults = schema.Bites(property, []byte(c.Given), t.run(d))
			case schema.Exercises(property, obligation, root, refusals) != nil:
				faults = []string{schema.Exercises(property, obligation, root, refusals).Error()}
			}
			for _, fault := range faults {
				l.untrue = append(l.untrue, fmt.Sprintf("%s: the case %q does not prove `%s`: %s", d.Cases(), c.Does, claimed, fault))
			}
			if len(faults) == 0 {
				l.proved[claimed] = c.Does
			}
		}
	}
	raw, _ := fs.ReadFile(t.FS, d.Pending())
	for _, line := range strings.Split(strings.TrimSpace(string(raw)), "\n") {
		waiting, mine := strings.CutPrefix(line, d.Document.Named()+" ")
		switch by, proved := l.proved[waiting]; {
		case line == "":
		case !mine || !slices.Contains(l.owed, waiting):
			l.unowed = append(l.unowed, fmt.Sprintf("%s: `%s` is owed by no property of a document", d.Pending(), line))
		case slices.Contains(l.pending, waiting):
			l.shrunk = append(l.shrunk, fmt.Sprintf("%s: `%s` is written twice", d.Pending(), line))
		case proved:
			l.shrunk = append(l.shrunk, fmt.Sprintf("%s: `%s` is pending, and the case %q proves it: remove the line", d.Pending(), line, by))
		default:
			l.pending = append(l.pending, waiting)
		}
	}
	for _, owed := range l.owed {
		if _, proved := l.proved[owed]; !proved && !slices.Contains(l.pending, owed) {
			l.unproved = append(l.unproved, fmt.Sprintf("%s: `%s %s` is owed: no case proves it, and no line says it is pending", d.Pending(), d.Document.Named(), owed))
		}
	}
	return l
}

func (t Tree) accounted(pick func(ledger) []string) []string {
	var v []string
	for _, d := range Documents {
		v = append(v, pick(t.ledger(d))...)
	}
	return v
}

// invariant: every property a document supports owes its proofs, and each proof is a case or a pending line: a
// property with neither blocks.
func (t Tree) supported() []string {
	return t.accounted(func(l ledger) []string { return l.unproved })
}

// invariant: a case and a pending line name a proof the document owes: a key that leaves the schema takes its
// cases and its lines with it.
func (t Tree) owedAlone() []string {
	return t.accounted(func(l ledger) []string { return l.unowed })
}

// invariant: the pending list only shrinks: a line a case already proves is removed, and none is written twice.
func (t Tree) shrinking() []string {
	return t.accounted(func(l ledger) []string { return l.shrunk })
}

// invariant: a case is true: its document is read with exactly the refusals it says, and it exercises each proof it
// claims; an effect proof is true when it bites.
func (t Tree) truthful() []string {
	return t.accounted(func(l ledger) []string { return l.untrue })
}

// value: the page of what is supported: one row per property of each described document, with what it holds and
// the proofs it owes, those a case proves and those that wait.
func (t Tree) Support() string {
	var b strings.Builder
	b.WriteString("# What each document supports, and its proofs\n\nGenerated by `make skeleton-generate` from the description of each document, its cases and its pending list; never edited by hand.\n\n")
	b.WriteString("A property is supported when it is a row here: the reading refuses every other key. Each row owes proofs, read from its shape: a case proves one, or a line of the pending list says it waits. A proof that is neither fails `make skeleton`, the pending list only shrinks, and nothing is released while it has a line.\n")
	for _, d := range Documents {
		l := t.ledger(d)
		var rows [][]string
		properties := d.Document.Properties()
		for _, property := range properties {
			var proved, waiting []string
			for _, obligation := range property.Owes {
				if _, isProved := l.proved[claim(property.Path, obligation)]; isProved {
					proved = append(proved, "`"+obligation+"`")
				} else {
					waiting = append(waiting, "`"+obligation+"`")
				}
			}
			name, role := "`"+property.Path+"`", property.Role.String()
			if property.Path == "" {
				name, role = "the document", ""
			}
			rows = append(rows, []string{name, property.Type, string(property.Presence), role, strings.Join(proved, " "), strings.Join(waiting, " ")})
		}
		fmt.Fprintf(&b, "\n## %s\n\nDescribed in `%s`; its cases are `%s`, its pending list `%s`.\n\n", d.Document.Named(), d.Folder, d.Cases(), d.Pending())
		b.WriteString(table([]string{"Property", "Holds", "Presence", "Role", "Proved", "Pending"}, rows))
		fmt.Fprintf(&b, "\n%d properties, %d proofs owed, %d proved, %d pending.\n", len(properties), len(l.owed), len(l.proved), len(l.pending))
	}
	return b.String()
}

func holds(field schema.Field) string {
	shape, said := field.Shape, ""
	if shape.Form == "list" {
		said, shape = "list of ", *shape.Of
	}
	switch shape.Form {
	case "object":
		said += shape.Noun
	case "word":
		words := make([]string, len(shape.Words))
		for i, word := range shape.Words {
			words[i] = "`" + word.Value + "`"
		}
		said += "one of " + strings.Join(words, ", ")
	case "yes-or-no":
		said += "`true` or `false`"
	default:
		said += "text"
	}
	for _, limit := range slices.Concat(field.Shape.Limits, shape.Limits) {
		if !strings.Contains(said, limit.Says) {
			said += ", " + limit.Says
		}
	}
	return said
}

// value: the part of a page that lists every key of a document, object by object, written from its description:
// what each key holds, whether it is owed, and what it is; then the keys of which exactly one is written, the rules
// across keys, and the keys that are gone.
func Keys(d schema.Described) string {
	var b strings.Builder
	var seen []string
	var section func(shape schema.Shape, title string)
	section = func(shape schema.Shape, title string) {
		if slices.Contains(seen, shape.Noun) {
			return
		}
		seen = append(seen, shape.Noun)
		fmt.Fprintf(&b, "\n### %s\n\n%s\n\n", title, shape.Says)
		var rows [][]string
		for _, field := range shape.Fields {
			presence := string(field.Presence)
			if field.Presence == schema.Fallback {
				presence = "optional, `" + field.Default + "` when absent"
			}
			rows = append(rows, []string{"`" + field.Key + "`", holds(field), presence, field.Says})
		}
		b.WriteString(table([]string{"Key", "Holds", "Presence", "What it is"}, rows))
		for _, group := range shape.Groups {
			fmt.Fprintf(&b, "\nIt %s: exactly one of `%s`.\n", group.Says, strings.Join(group.Arms, "`, `"))
		}
		for _, field := range shape.Fields {
			inner := field.Shape
			if inner.Form == "list" {
				inner = *inner.Of
			}
			if inner.Form == "object" {
				section(inner, strings.ToUpper(inner.Noun[:1])+inner.Noun[1:])
			}
		}
	}
	root := d.Describe()
	fmt.Fprintf(&b, "A file opens with `kind: %s`, and carries no number: one shape is read, and a file that does not fit is refused with its line, its column and what to change.\n", d.Named())
	section(root, "The keys of "+root.Noun)
	if gone := d.Gone(); len(gone) > 0 {
		b.WriteString("\n### The keys that are gone\n\nEach is refused with these words, and nothing under it is read.\n\n")
		for _, hint := range gone {
			fmt.Fprintf(&b, "- `%s`: %s.\n", hint.Path, hint.Says)
		}
	}
	return b.String()
}

// invariant: a document described on the schema is held by the gate: the folder that describes one is the folder of
// a document `Documents` lists, so no description has properties that nothing proves and no line says wait.
func (t Tree) heldDocuments() []string {
	var v []string
	for _, file := range t.zoneFiles(isGo) {
		switch {
		case t.proof(file), strings.HasPrefix(file, kernel+"/schema/"), !t.describes(file):
		case !slices.ContainsFunc(Documents, func(d Described) bool { return d.Folder == path.Dir(file) }):
			v = append(v, file+": describes a document `Documents` does not list: its properties are on no page of what is supported, and none is proved or pending")
		}
	}
	return v
}

// value: whether a Go file writes the type of a described document, `Document[…]` of the schema brick, under
// whatever name the file imports the brick by.
func (t Tree) describes(file string) bool {
	raw, _ := fs.ReadFile(t.FS, file)
	parsed, err := parser.ParseFile(token.NewFileSet(), file, raw, parser.SkipObjectResolution)
	if err != nil {
		return false
	}
	var names []string
	for _, spec := range parsed.Imports {
		if imported, _ := strconv.Unquote(spec.Path.Value); imported == Module+"/"+kernel+"/schema" {
			name := "schema"
			if spec.Name != nil {
				name = spec.Name.Name
			}
			names = append(names, name)
		}
	}
	found := false
	ast.Inspect(parsed, func(n ast.Node) bool {
		var generic ast.Expr
		switch indexed := n.(type) {
		case *ast.IndexExpr:
			generic = indexed.X
		case *ast.IndexListExpr:
			generic = indexed.X
		}
		if selector, isSelector := generic.(*ast.SelectorExpr); isSelector && selector.Sel.Name == "Document" {
			if brick, isName := selector.X.(*ast.Ident); isName && slices.Contains(names, brick.Name) {
				found = true
			}
		}
		return !found
	})
	return found
}

// value: the one file of a folder that names an old shape: the list of the keys its document no longer has.
const retiredFile = "retired.go"

// invariant: what is retired is kept apart from what lives: `schema.Retired` is called in a `retired.go` and nowhere
// else, the brick that gives it and proofs excepted, and that file imports the schema alone, so it can read nothing.
func (t Tree) retiredApart() []string {
	var v []string
	for _, file := range t.zoneFiles(isGo) {
		raw, _ := fs.ReadFile(t.FS, file)
		names := strings.Contains(string(raw), "schema.Retired(")
		switch isTheFile := strings.HasSuffix(file, "/"+retiredFile); {
		case t.proof(file), strings.HasPrefix(file, kernel+"/schema/"):
		case names && !isTheFile:
			v = append(v, fmt.Sprintf("%s: names a retired key: the keys a document no longer has are one list, in the `%s` beside its description", file, retiredFile))
		case isTheFile && !slices.Equal(t.imports(file), []string{Module + "/" + kernel + "/schema"}):
			v = append(v, fmt.Sprintf("%s: imports %v: the list of retired keys imports the schema alone, and reads nothing", file, t.imports(file)))
		}
	}
	return v
}

// invariant: a judge that knows nothing of the reading and was not written here: a validator of JSON Schema 2020-12
// compiles the generated schema, which it refuses when it is no valid JSON Schema, and holds a document against it.
// Where it and the reading disagree on the structure of a document, the derivation is wrong.
func Judged(generated string, document []byte) (bool, error) {
	compiled, err := jsonschema.UnmarshalJSON(strings.NewReader(generated))
	if err != nil {
		return false, err
	}
	compiler := jsonschema.NewCompiler()
	compiler.DefaultDraft(jsonschema.Draft2020)
	if err := compiler.AddResource("generated.schema.json", compiled); err != nil {
		return false, err
	}
	judge, err := compiler.Compile("generated.schema.json")
	if err != nil {
		return false, err
	}
	var held any
	if yaml.Unmarshal(document, &held) != nil {
		return false, nil
	}
	written, err := json.Marshal(held)
	if err != nil {
		return false, nil
	}
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(written))
	if err != nil {
		return false, err
	}
	return judge.Validate(instance) == nil, nil
}
