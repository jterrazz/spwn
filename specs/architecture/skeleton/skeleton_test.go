package skeleton_test

import (
	"crypto/sha256"
	"encoding/hex"
	"flag"
	"fmt"
	"os"
	"path"
	"regexp"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"go.yaml.in/yaml/v3"
	"spwn.sh/app"
	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"

	"spwn.sh/core/kernel/generator"
	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/plugin"
	"spwn.sh/extensions/example"
	"spwn.sh/specs/architecture/skeleton"
)

var update = flag.Bool("update", false, "rewrite everything generated: the manifests, the skills, the types, the displays of the window, the surface of the API, the page of the borders")

const root = "../../.."

func TestTheRepositoryKeepsEveryRule(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	for _, rule := range skeleton.Rules {
		for _, violation := range rule.Check(tree) {
			t.Errorf("%s: %s", rule.Name, violation)
		}
	}
}

// value: the calls a list of handlers answers, each under the unit of the tree that declares it.
func metasOf(tree skeleton.Tree, handlers []call.Handler) map[string][]call.Meta {
	calls := map[string][]call.Meta{}
	for _, handler := range handlers {
		meta := handler.Meta()
		owner := tree.OwnerOf(meta.Name)
		calls[owner] = append(calls[owner], meta)
	}
	return calls
}

// invariant: everything generated is what its source generates, byte for byte: for a brick the program composes, its
// skill and the types of its documents; for an extension, its manifest too; for the window, the displays of the
// program's list; for the API, its exported surface.
func TestWhatIsGeneratedIsFresh(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	composed, err := app.Compose()
	if err != nil {
		t.Fatal(err)
	}
	calls := metasOf(tree, composed.Calls)
	values := map[string]extension.Extension{}
	for _, part := range append(composed.Parts, example.Extension()) {
		values[part.Name] = part
	}
	units := map[string]string{}
	for _, brickPath := range slices.Sorted(func(yield func(string) bool) {
		for brickPath := range tree.Bricks {
			if !yield(brickPath) {
				return
			}
		}
	}) {
		brick := tree.Bricks[brickPath]
		name := path.Base(brickPath)
		units[name] = brickPath
		metas := calls[brickPath]
		delete(calls, brickPath)
		asks := tree.Asks
		if brick.Extension != nil {
			value, known := values[name]
			if !known {
				t.Errorf("%s: an extension no program lists, and not the specimen: list it in a program, or delete its folder", brickPath)
				continue
			}
			fresh(t, brickPath+"/extension.yaml", host.Manifest(value))
			metas = nil
			for _, handler := range host.Calls(value, nil) {
				metas = append(metas, handler.Meta())
			}
			asks = func(name string) bool {
				return slices.ContainsFunc(value.Commands, func(c extension.Command) bool { return c.Call == name && (c.Confirms || c.Names) })
			}
		}
		for _, meta := range metas {
			if meta.Confirms != asks(meta.Name) {
				t.Errorf("%s: the call %s asks before it runs: %v, and its declaration says %v", brickPath, meta.Name, meta.Confirms, asks(meta.Name))
			}
			if brick.Extension == nil && meta.Watch != tree.Watches(meta.Name) {
				t.Errorf("%s: the call %s answers again at each change: %v, and its declaration says %v", brickPath, meta.Name, meta.Watch, tree.Watches(meta.Name))
			}
		}
		if len(metas) == 0 {
			continue
		}
		fresh(t, brickPath+"/skill/SKILL.md", generator.Skill(app.Program, name, brick.Purpose, metas))
		if _, err := os.Stat(root + "/" + brickPath + "/display"); err == nil {
			fresh(t, brickPath+"/display/contract.ts", generator.Types(metas))
		}
		var published []string
		for _, meta := range metas {
			published = append(published, meta.Name)
		}
		if brick.Extension == nil && !slices.Equal(published, brick.Publishes.Calls) {
			t.Errorf("%s/brick.yaml publishes the calls %v, and its composition root answers %v", brickPath, brick.Publishes.Calls, published)
		}
	}
	for _, metas := range calls {
		for _, meta := range metas {
			t.Errorf("the program composes the call %s, which no unit of the tree declares", meta.Name)
		}
	}
	fresh(t, "app/desktop/src/composition/pages.generated.ts", coded(t, composed.Parts, units))
	fresh(t, "app/desktop/src/composition/contributions.generated.ts", contributions(composed.Parts))
	script, err := skeleton.ScriptSurface(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	reported, _ := os.ReadFile(root + "/" + skeleton.ScriptReport)
	if err := skeleton.Raised(path.Dir(skeleton.ScriptReport), string(reported), script, extension.API); err != nil {
		t.Fatal(err)
	}
	fresh(t, skeleton.ScriptReport, skeleton.Report(script, extension.API))
	fresh(t, "docs/reference/configuration.md", generator.Reference(app.Program, "configuration.yaml", composed.Sections))
	for _, exposed := range skeleton.APIs {
		surface, err := skeleton.Surface(os.DirFS(root), exposed.Folder)
		if err != nil {
			t.Fatal(err)
		}
		committed, _ := os.ReadFile(root + "/" + exposed.Folder + "/api.txt")
		if err := skeleton.Raised(exposed.Folder, string(committed), surface, exposed.Number); err != nil {
			t.Fatal(err)
		}
		fresh(t, exposed.Folder+"/api.txt", skeleton.Report(surface, exposed.Number))
		reference, err := skeleton.Reference(os.DirFS(root), exposed)
		if err != nil {
			t.Fatal(err)
		}
		fresh(t, exposed.Page, reference)
	}
	if tree, err = skeleton.Load(os.DirFS(root)); err != nil {
		t.Fatal(err)
	}
	manifests, err := tree.Manifests()
	if err != nil {
		t.Fatal(err)
	}
	fresh(t, tree.Product.Laws+"/borders.md", page(t, tree))
	fresh(t, skeleton.MapPage, skeleton.Map(tree))
	fresh(t, skeleton.CommandsPage, skeleton.Commands(tree))
	fresh(t, skeleton.QuestionsFile, skeleton.QuestionsScript(tree))
	fresh(t, skeleton.CoveragePage, skeleton.CoverageOf(living(app.Extensions), manifests))
	for _, described := range skeleton.Documents {
		fresh(t, described.Schema(), generator.JSONSchema(described.Document))
	}
	fresh(t, skeleton.SupportPage, tree.Support())
}

// value: every document the two judges are held to: each case of a described document, and each manifest of the
// store.
func corpus(t *testing.T, described skeleton.Described) map[string]string {
	t.Helper()
	documents := map[string]string{}
	raw, err := os.ReadFile(root + "/" + described.Cases())
	if err != nil {
		t.Fatal(err)
	}
	var cases []skeleton.Case
	if err := yaml.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	for _, c := range cases {
		documents["the case "+c.Does] = c.Given
	}
	entries, _ := os.ReadDir(root + "/store/plugins")
	for _, entry := range entries {
		if written, err := os.ReadFile(root + "/store/plugins/" + entry.Name() + "/entry.yaml"); err == nil {
			documents["the plugin "+entry.Name()] = string(written)
		}
	}
	return documents
}

// value: the documents on which the reading and the independent judge disagree about the structure, and how many
// each accepted and refused. A document refused for its strictness alone, or by a rule across keys alone, is one
// the schema cannot see, and is left out or counted as accepted.
func disagreements(t *testing.T, described skeleton.Described, generated string, documents map[string]string) (apart []string, accepted, refused int) {
	t.Helper()
	for name, document := range documents {
		_, refusals := described.Document.Judge("entry.yaml", []byte(document))
		structure, strict := true, false
		for _, refusal := range refusals {
			strict = strict || refusal.Rule == "strict" || refusal.Rule == "unreadable"
			structure = structure && strings.HasPrefix(refusal.Rule, "rule.")
		}
		if strict {
			continue
		}
		judged, err := skeleton.Judged(generated, []byte(document))
		if err != nil {
			t.Fatal(err)
		}
		if judged != structure {
			apart = append(apart, name)
		}
		if structure {
			accepted++
		} else {
			refused++
		}
	}
	slices.Sort(apart)
	return apart, accepted, refused
}

// invariant: what is derived agrees with what reads: on every case and every manifest of the store, the reading and
// a judge that knows the generated JSON Schema alone both accept the structure, or both refuse it.
func TestTheGeneratedSchemaAgreesWithTheReading(t *testing.T) {
	for _, described := range skeleton.Documents {
		apart, accepted, refused := disagreements(t, described, generator.JSONSchema(described.Document), corpus(t, described))
		if len(apart) > 0 {
			t.Errorf("%s: the reading and the generated schema disagree on %q", described.Schema(), apart)
		}
		if accepted < 10 || refused < 10 {
			t.Errorf("%s: the two judges were held to %d accepted and %d refused documents, too few to mean anything", described.Schema(), accepted, refused)
		}
	}
}

// invariant: the agreement bites: a schema that lost one limit, one closed list of keys or one group is seen, on a
// document the corpus already holds.
func TestTheIndependentJudgeSeesADerivationThatLies(t *testing.T) {
	described := skeleton.Documents[0]
	generated := generator.JSONSchema(described.Document)
	documents := corpus(t, described)
	for _, lie := range [][2]string{
		{`"minItems": 1`, `"minItems": 0`},
		{`"additionalProperties": false`, `"additionalProperties": true`},
		{`"oneOf"`, `"anyOf"`},
		{`"const": "plugin"`, `"const": "kit"`},
		{`"minLength": 1`, `"minLength": 0`},
	} {
		if !strings.Contains(generated, lie[0]) {
			t.Fatalf("the schema holds no %s", lie[0])
		}
		if apart, _, _ := disagreements(t, described, strings.ReplaceAll(generated, lie[0], lie[1]), documents); len(apart) == 0 {
			t.Errorf("a schema where %s became %s agrees with the reading on every document", lie[0], lie[1])
		}
	}
	for _, broken := range [][2]string{
		{`"type": "string"`, `"type": "text"`},
		{`"minItems": 1`, `"minItems": -1`},
		{`"pattern": "^`, `"pattern": "(^`},
	} {
		if _, err := skeleton.Judged(strings.Replace(generated, broken[0], broken[1], 1), []byte("kind: plugin\n")); err == nil {
			t.Errorf("a schema where %s became %s is no JSON Schema, and it is judged with", broken[0], broken[1])
		}
	}
}

// invariant: every contribution point of the manifest is written by at least one plugin of the store: a key the API
// holds and no plugin uses is a key no plugin needed.
func TestEveryContributionPointIsUsedByAPluginOfTheStore(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	manifests, err := tree.Manifests()
	if err != nil {
		t.Fatal(err)
	}
	covered := skeleton.PluginCoverage(manifests)
	if len(covered) < 10 {
		t.Fatalf("the manifest has %d contribution points: its type is not read", len(covered))
	}
	for _, point := range covered {
		if len(point.By) == 0 {
			t.Errorf("%s: a contribution point of the manifest no plugin of the store uses: remove it from `core/plugin`, or shelve the plugin that needs it", point.Concept)
		}
	}
}

// invariant: the coverage of the manifest bites: with one plugin that holds a setting alone, the setting is covered
// with the keys it writes, and the app, its methods and the skills are not.
func TestAContributionPointNoPluginUsesIsSeen(t *testing.T) {
	alone, refusals := plugin.Document.Judge("entry.yaml", []byte("kind: plugin\nname: clock\nsummary: 'The clock.'\nsettings:\n    - {name: timezone, summary: 'The zone.', values: [utc]}\n"))
	if len(refusals) > 0 {
		t.Fatal(refusals)
	}
	used := map[string]bool{}
	for _, point := range skeleton.PluginCoverage(map[string]*schema.Node{"clock": alone}) {
		used[point.Concept] = len(point.By) > 0
	}
	for point, want := range map[string]bool{"settings": true, "settings.name": true, "settings.values": true, "settings.effect": false, "settings.files.to": false, "app": false, "app.methods.script.url": false, "skills.from.repo": false, "requires": false} {
		if got, known := used[point]; !known || got != want {
			t.Errorf("%s: used is %v and known is %v, want used %v", point, got, known, want)
		}
	}
	for _, key := range []string{"", "kind", "name", "summary"} {
		if _, counted := used[key]; counted {
			t.Errorf("%s says which plugin it is, and is counted as a contribution point", key)
		}
	}
}

// value: the extensions of a list that are written: an outline gives names alone, and proves no concept.
func living(listed []extension.Extension) []extension.Extension {
	return slices.DeleteFunc(slices.Clone(listed), func(e extension.Extension) bool { return e.Outline != nil })
}

// invariant: every concept of the API is used by at least one living extension the program lists. The specimen of
// the proofs is not one of them: a concept it alone gives is a concept no feature needed.
func TestEveryConceptOfTheAPIIsUsedByALivingExtension(t *testing.T) {
	covered := skeleton.Coverage(living(app.Extensions))
	if len(covered) < 8 {
		t.Fatalf("the API has %d concepts: its value is not read", len(covered))
	}
	for _, concept := range covered {
		if len(concept.By) == 0 {
			t.Errorf("%s: a concept of the API no living extension uses: remove it from `core/extension`, or write the extension that needs it", concept.Concept)
		}
	}
}

// invariant: the coverage bites: with the specimen alone every concept it gives is covered and the grant it does not
// declare is not, and a list of outlines covers nothing.
func TestAConceptNoLivingExtensionUsesIsSeen(t *testing.T) {
	var unused []string
	for _, concept := range skeleton.Coverage([]extension.Extension{example.Extension()}) {
		if len(concept.By) == 0 {
			unused = append(unused, concept.Concept)
		}
	}
	if !slices.Equal(unused, []string{"Grant `host-files`"}) {
		t.Errorf("the specimen alone leaves %q unused", unused)
	}
	outline := extension.Extension{Name: "soon", Outline: &extension.Outline{Calls: []string{"soon.read"}}}
	for _, concept := range skeleton.Coverage(living([]extension.Extension{outline})) {
		if len(concept.By) != 0 {
			t.Errorf("%s is said covered by %v, with an outline alone", concept.Concept, concept.By)
		}
	}
}

// invariant: the map answers for every unit: each one the tree declares is listed with its status and its purpose,
// and each old unit has a line that says what became of it.
func TestTheMapListsEveryUnitAndEveryOldUnit(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	page := skeleton.Map(tree)
	if !strings.Contains(page, "\n"+skeleton.NoWebsite+"\n") {
		t.Errorf("the map does not say where the code of the website is, and that it has no home in this design")
	}
	listed := 0
	for _, units := range tree.Listing() {
		for _, unit := range units {
			listed++
			if unit.Purpose == "" || unit.Status == "" || !strings.Contains(page, "| `"+unit.Path+"` ") {
				t.Errorf("%s: the map does not list it with its status and its purpose", unit.Path)
			}
		}
	}
	if declared := len(tree.Bricks) + len(tree.Faces) + len(tree.Units); listed <= declared {
		t.Errorf("the map lists %d units, and the tree declares %d bricks, faces and units beside the API and the kinds of the source", listed, declared)
	}
	for _, folder := range skeleton.Replaced {
		entries, err := os.ReadDir(root + "/" + folder)
		if err != nil {
			t.Fatal(err)
		}
		for _, entry := range entries {
			old := folder + "/" + entry.Name()
			if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") || slices.Contains(skeleton.Replaced, old) {
				continue
			}
			if !strings.Contains(page, "| `"+old+"` ") || regexp.MustCompile("`"+regexp.QuoteMeta(old)+"` +\\| no row").MatchString(page) {
				t.Errorf("%s: an old unit, and the map does not say what became of it", old)
			}
		}
	}
}

// invariant: the reverse check bites: an old unit with no row is said to have none, and one whose rows all delete it
// is said dropped.
func TestTheMapSaysAnOldUnitHasNoRow(t *testing.T) {
	files := sound()
	files["__legacy__/packages/world/x.go"] = "package world\n"
	fsys := fstest.MapFS{}
	for name, content := range files {
		fsys[name] = &fstest.MapFile{Data: []byte(content)}
	}
	tree, err := skeleton.Load(fsys)
	if err != nil {
		t.Fatal(err)
	}
	page := skeleton.Map(tree)
	for _, want := range []string{"`__legacy__/packages/world` +\\| no row", "`__legacy__/apps/cli` +\\| dropped", "`core/machine/image` +\\| core +\\| outline"} {
		if !regexp.MustCompile(want).MatchString(page) {
			t.Errorf("the map of the fixture does not say %q:\n%s", want, page)
		}
	}
}

// value: the bodies of the coded pages of the window, written from the program's list: one import per page a part of
// the program draws by code, from the folder of the unit that gives it. A page of blocks adds no line, and the window
// names no body by hand.
func coded(t *testing.T, parts []extension.Extension, units map[string]string) string {
	t.Helper()
	var imports, names []string
	for _, part := range parts {
		for _, shown := range part.Pages {
			if shown.Code == "" {
				continue
			}
			unit, known := units[part.Name]
			if !known {
				t.Fatalf("%s gives a page, and is no unit of the tree", part.Name)
			}
			imports = append(imports, fmt.Sprintf("import { %s } from '../../../../%s/display/%s.ts';\n", shown.Code, unit, shown.Code))
			names = append(names, shown.Code)
		}
	}
	from := func(line string) string { return line[strings.Index(line, " from "):] }
	slices.SortFunc(imports, func(a, b string) int { return strings.Compare(from(a), from(b)) })
	slices.Sort(names)
	return "import type { CodedPage } from '@spwn/extension';\n\n" + strings.Join(imports, "") +
		"\n/** The body of every coded page this build draws, by the name its page gives; written by `make skeleton-generate` from the list of the program. */\n" +
		"export const pages: Record<string, CodedPage> = { " + strings.Join(names, ", ") + " };\n"
}

// invariant: what an extension contributes to the desktop is read from the list of the program, in its order: the
// checks, the glances and the histories it declares, by their names, which an engine answers; its name; whether it is
// an outline; the icon and the order of its first page, when it gives or outlines one; the space it adds to and the
// title of its entry: the title of the first page an outline declares, or
// its name with its first letter raised. A brick of the core says no space and contributes no entry.
func contributions(parts []extension.Extension) string {
	quoted := func(names []string) string {
		said := make([]string, len(names))
		for i, name := range names {
			said[i] = "'" + name + "'"
		}
		return "[" + strings.Join(said, ", ") + "]"
	}
	var rows []string
	for _, part := range parts {
		if part.Space == "" {
			continue
		}
		var checks, glances, histories []string
		for _, check := range part.Checks {
			checks = append(checks, check.Name)
		}
		for _, history := range part.Histories {
			histories = append(histories, history.Name)
		}
		if part.Outline != nil {
			checks = part.Outline.Checks
		}
		title := strings.ToUpper(part.Name[:1]) + part.Name[1:]
		if part.Outline != nil && len(part.Outline.Pages) > 0 {
			title = part.Outline.Pages[0].Title
		}
		listed := ""
		if pages := host.Listed(part); len(pages) > 0 {
			listed = fmt.Sprintf("        listed: { icon: '%s', order: %d },\n", pages[0].Icon, pages[0].Order)
		}
		rows = append(rows, fmt.Sprintf("    {\n        checks: %s,\n        glances: %s,\n        histories: %s,\n%s        name: '%s',\n        outline: %t,\n        space: '%s',\n        title: '%s',\n    },\n",
			quoted(checks), quoted(glances), quoted(histories), listed, part.Name, part.Outline != nil, part.Space, title))
	}
	return "import type { Contribution } from '../application/gateway/engine.ts';\n" +
		"\n/** Every extension of the program, in its order, with the names it declares that an engine answers, the space it adds to and the title of its entry; written by `make skeleton-generate` from the list of the program. */\n" +
		"export const contributions: readonly Contribution[] = [\n" + strings.Join(rows, "") + "];\n"
}

func fresh(t *testing.T, file, want string) {
	t.Helper()
	if *update {
		if err := os.MkdirAll(path.Dir(root+"/"+file), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(root+"/"+file, []byte(want), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if got, _ := os.ReadFile(root + "/" + file); string(got) != want {
		t.Errorf("%s is not what its source generates: run `make skeleton-generate`", file)
	}
}

// invariant: the exported surface of the API is a committed report, and a surface that changes without `API` being
// raised is refused, whether the report is being checked or rewritten.
func TestASurfaceThatChangesWithoutARaisedAPIIsRefused(t *testing.T) {
	const api = "core/extension"
	committed := skeleton.Report("func Bind()\n", 3)
	for _, c := range []struct {
		does    string
		surface string
		api     int
		refused bool
	}{
		{"the same surface, the same number", "func Bind()\n", 3, false},
		{"a changed surface, a raised number", "func Bind()\nfunc More()\n", 4, false},
		{"a changed surface, the same number", "func Bind()\nfunc More()\n", 3, true},
		{"a changed surface, a lowered number", "func Bind()\nfunc More()\n", 2, true},
	} {
		if err := skeleton.Raised(api, committed, c.surface, c.api); (err != nil) != c.refused {
			t.Errorf("%s: got %v", c.does, err)
		}
	}
	if err := skeleton.Raised(api, "", "func Bind()\n", 0); err != nil {
		t.Errorf("a first report: got %v", err)
	}
}

// value: the page of the borders: every rule, what tempting crossings print, the proofs that run the program, and who
// may see whom.
func page(t *testing.T, tree skeleton.Tree) string {
	var b strings.Builder
	b.WriteString("# The borders\n\nGenerated by `make skeleton-generate` from the rules, their fixtures and the declarations; never edited by hand.\n\n## The rules\n\n")
	b.WriteString("`make skeleton-borders` prints them, each with its verdict on the repository and the number of fixtures that prove it bites.\n\n")
	for _, rule := range skeleton.Rules {
		count := 0
		for _, fixture := range fixtures {
			if fixture.rule == rule.Name {
				count++
			}
		}
		fmt.Fprintf(&b, "- **%s** (%d fixtures): %s.\n", rule.Name, count, rule.Protects)
	}
	b.WriteString("\n## The proofs that run the program\n\nA rule reads the tree; these build it and run it. `make skeleton-borders` runs each and prints its verdict.\n\n")
	for _, proof := range skeleton.Proofs {
		fmt.Fprintf(&b, "- **%s**: %s. `%s` in `%s`; it bites: `%s`.\n", proof.Name, proof.Protects, proof.Test, proof.Package, proof.Bites)
	}
	b.WriteString("\n" + skeleton.TestOnly())
	b.WriteString("\n## Configuration, setting, key: who owns what\n\nThree things hold a value and are kept apart, by name and by rule. A unit that wants one declares it in the concept that owns it, and a configuration key that takes the name of a setting or of a Machinefile key is refused, when the tree is judged and again when the program is composed.\n\n")
	b.WriteString("- **Configuration**: how the PROGRAM runs. Declared as a section by each unit, in its own folder; read once at the start by the one adapter of the engine, from the defaults, `configuration.yaml`, then the environment; handed to each unit as its own section and no other. Reference: `docs/reference/configuration.md`, generated.\n")
	b.WriteString("- **Setting**: a state of the owner's MACHINE, set, read and taken back by `setting`, in the core; it is a plugin of the store, never given by an extension, and the store declares theones that are data.\n")
	b.WriteString("- **Machinefile key**: what a machine SHOULD be, written in the Machinefile of a project; an extension gives one as a `Key`, whose plan the core shows and runs.\n")
	b.WriteString("\n" + skeleton.Split())
	b.WriteString("\n## When TypeScript needs a rule of the core\n\nThere are three answers, and none of them is a copy: a rule is never written in two languages.\n\n")
	b.WriteString("- **The rule stays in Go, and the document carries its result.** Whether a disk is nearly full is decided once, by `NearlyFull` in `extensions/storage/internal/domain/disk.go`; the check answers a finding, a sentence with its repair, and what draws it reads the sentence and computes no percentage.\n")
	b.WriteString("- **Pure presentation lives in a TypeScript primitive.** How a text is made safe to place in markup is `escaped`, in `core/extension/package/src/index.ts`: it exists in TypeScript alone, since nothing in Go draws; what every surface is drawn with comes the same way, in `ui/`.\n")
	b.WriteString("- **Shared values are generated.** The shape of what `storage.show` answers is declared in `extensions/storage/contract/storage.go`, and `extensions/storage/display/contract.ts` is written from it by `make skeleton-generate`; the display imports it.\n")
	b.WriteString("\nA rule checks what can be checked. A type a generator writes for TypeScript is declared by hand nowhere else (\"a generated type has no twin written by hand\"); a contract and a domain in TypeScript do no I/O, and a display never fetches, so a document is the only thing TypeScript is handed.\n")
	b.WriteString("\n## What breaks if you cross a border\n\nEach message below is what the rule printed on a tree with that one thing wrong.\n")
	for _, fixture := range fixtures {
		if fixture.shown == "" {
			continue
		}
		files := sound()
		fixture.do(files)
		said := slices.DeleteFunc(judgeOn(t, files, fixture.breaks)[fixture.rule], func(violation string) bool { return !strings.Contains(violation, fixture.says) })
		fmt.Fprintf(&b, "\n### %s\n\nRule: %s.\n\n```text\n%s\n```\n", fixture.shown, fixture.rule, strings.Join(said, "\n"))
	}
	b.WriteString("\n## Who may see whom\n\nA band is a zone, with its living units; an arrow is a zone it may import. An arrow that is not drawn is an import that is refused.\n\n```mermaid\n")
	b.WriteString(skeleton.Picture(tree))
	b.WriteString("```\n")
	return b.String()
}

func readme(title, purpose string) string { return "# " + title + "\n\n" + purpose + "\n" }

func bordered(title, purpose string) string {
	return readme(title, purpose) + "\n## Owns\n\n- Its own nouns.\n\n## Never\n\n- A neighbour's noun: it goes to the neighbour.\n"
}

func outlined(title, purpose string) string {
	return readme(title, purpose) + "\n## Contract\n\n- Owns: its own nouns.\n- Imports: the kernel.\n- Imported by: a program.\n"
}

func brick(name, status string, more ...string) string {
	return "brick: " + name + "\npurpose: 'It is " + name + ".'\nstatus: " + status + "\nlanguage: go\n" + strings.Join(more, "")
}

func hostOf(name, status string) string {
	return "face: " + name + "\npurpose: 'It is " + name + ".'\nstatus: " + status + "\nlanguage: go\n"
}

func zone(name string, more ...string) string {
	return "zone: " + name + "\npurpose: 'It is " + name + ".'\n" + strings.Join(more, "")
}

func manifest(name string, more ...string) string {
	return "extension: " + name + "\nsummary: 'It is " + name + ".'\napi: 0\nstatus: living\nspace: machine\n" + strings.Join(more, "")
}

const (
	accountsManifest = "grants: [run-on-machine, host-files]\nkinds: [sign-in]\ncalls: [accounts.list]\nkeys: [signins]\npages:\n    - {id: sign-ins, title: Sign-ins, icon: key, order: 1, pattern: table, call: accounts.list, code: signins}\ncommands:\n    - {call: accounts.list, on: machine, bare: true, refuses: []}\n"
	accountsValue    = "package accounts\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts/internal/application\"\n\t_ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n)\n\nfunc Extension() {}\n"
	osZone           = "imports: [core/kernel, core/extension, core/engine, core/machine, core/agent, primitives]\nspace: os\n"
	engineBrick      = "composes: true\nneeds: [core/kernel/call]\n"
	engineZone       = "imports: [core/kernel, core/extension]\nholds:\n    - host\n    - specs\n"
	programBrick     = "faces: [cli, desktop]\nneeds: [core/kernel/command, core/engine/engine, core/machine/machine, primitives/board]\nimports: [core/kernel, core/extension, core/engine, core/machine, core/agent, primitives, extensions, ui, store]\n"
)

// value: the smallest tree that keeps every rule: each fixture below is this one with a single thing wrong.
func sound() map[string]string {
	return map[string]string{
		"go.mod":                         "module spwn.sh\n\ngo 1.27.3\n\nrequire go.yaml.in/yaml/v3 v3.0.5\n",
		"product.yaml":                   "product: spwn\nprogram: spwn\nzones: [core/kernel, core/extension, core/plugin, core/engine, core/machine, core/agent, core/os, primitives, extensions, ui, store, app]\nlaws: laws\nleaf: spwn-next\nbeside: [docs]\nparts:\n    - {name: Machines, space: machine, state: running, home: [core/machine]}\n",
		"studio.config.ts":               "export default { roots: { __legacy__: 'set aside' } };\n",
		"README.md":                      "# spwn\n",
		"pnpm-workspace.yaml":            "packages:\n    - 'core/extension/package'\n",
		"pnpm-lock.yaml":                 "packages:\n    left-pad@1.0.0:\n        deprecated: this package is no longer kept\n",
		"docs/README.md":                 "# The manual\n",
		"docs/guides/README.md":          readme("guides", "It is guides."),
		"docs/guides/unit.yaml":          "unit: guides\npurpose: 'It is guides.'\nstatus: living\n",
		"__legacy__/MIGRATION.md":        "| Path | Destination | Because |\n| --- | --- | --- |\n| `__legacy__/machines` | `core/machine/machine` | |\n| `__legacy__/ports` | `extensions/storage` | |\n| `__legacy__/apps/cli` | `deleted` | one program replaces it |\n",
		"__legacy__/machines/x.go":       "package machines\n",
		"__legacy__/ports/x.go":          "package ports\n",
		"__legacy__/apps/cli/main.go":    "package main\n\nimport _ \"spwn.sh/packages/world\"\n",
		"laws/README.md":                 "the laws\n",
		"laws/tree.go":                   "package laws\n\nimport (\n\t_ \"go.yaml.in/yaml/v3\"\n\t_ \"spwn.sh/core/kernel/call\"\n)\n\nconst set = \"__legacy__\"\n",
		"core/README.md":                 "# core\n\nWhat the product is with nothing added.\n",
		"core/kernel/README.md":          bordered("core/kernel", "It is core/kernel."),
		"core/kernel/zone.yaml":          zone("core/kernel"),
		"core/kernel/call/README.md":     readme("call", "It is call."),
		"core/kernel/call/brick.yaml":    brick("call", "living", "ring: vocabulary\n"),
		"core/kernel/call/call.go":       "package call\n",
		"core/kernel/command/README.md":  readme("command", "It is command."),
		"core/kernel/command/brick.yaml": brick("command", "living", "ring: machinery\n", "needs: [core/kernel/call]\n"),
		"core/kernel/command/command.go": "package command\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/kernel/page/README.md":     readme("page", "It is page."),
		"core/kernel/page/brick.yaml":    brick("page", "living", "ring: vocabulary\n"),
		"core/kernel/page/icon.go":       soundIcons,

		"core/extension/README.md":                           bordered("core/extension", "It is core/extension."),
		"core/extension/zone.yaml":                           zone("core/extension", "imports: [core/kernel]\n", "api: true\n", "holds:\n    - package\n"),
		"core/extension/extension.go":                        "package extension\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/extension/api.txt":                             "api: 0\n",
		"core/engine/host/host.go":                           "package host\n\nimport (\n\t_ \"go.yaml.in/yaml/v3\"\n\t_ \"spwn.sh/core/extension\"\n)\n",
		"core/engine/specs/extensiontest/suite.go":           "package extensiontest\n\nimport _ \"spwn.sh/core/extension\"\n",
		"core/extension/package/src/index.ts":                "export const api = 0;\n\nexport type Icon = 'key' | 'layers';\n\nexport type Page = {\n    readonly id: string;\n};\n",
		"core/extension/package/src/__tests__/index.test.ts": "import { api } from '../index';\n",

		"core/plugin/README.md": bordered("core/plugin", "It is core/plugin."),
		"core/plugin/zone.yaml": zone("core/plugin", "imports: [core/kernel]\n", "api: true\n", "holds:\n    - specs\n"),
		"core/plugin/plugin.go": "package plugin\n\nimport _ \"spwn.sh/core/kernel/call\"\n",

		"core/plugin/retired.go":               "package plugin\n\nimport \"spwn.sh/core/kernel/schema\"\n\nvar retired = []schema.Hint{schema.Retired(\"manifest\", \"remove the line\")}\n",
		"core/plugin/specs/schema/pending.txt": skeleton.Documents[0].AllPending(),
		"core/plugin/api.txt":                  "api: 0\n",

		"core/machine/README.md":                                        bordered("core/machine", "It is core/machine."),
		"core/core.go":                                                  "package core\n\nimport (\n\t_ \"spwn.sh/core/engine/engine\"\n\t_ \"spwn.sh/core/machine/machine\"\n\t_ \"spwn.sh/core/machine/setting\"\n)\n",
		"core/engine/README.md":                                         bordered("core/engine", "It is core/engine."),
		"core/engine/zone.yaml":                                         zone("core/engine", engineZone),
		"core/engine/link/README.md":                                    outlined("link", "It is link."),
		"core/engine/link/brick.yaml":                                   brick("link", "outline"),
		"core/machine/zone.yaml":                                        zone("core/machine", "imports: [core/kernel, core/extension, core/engine]\n", "space: machine\n"),
		"core/machine/machine/README.md":                                bordered("machine", "It is machine."),
		"core/machine/machine/brick.yaml":                               brick("machine", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [machines.list]\n    inputs: {machines.list: []}\n    refuses: {machines.list: []}\n"),
		"core/machine/machine/contract/list.go":                         "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n\n" + soundPage,
		"core/machine/machine/composition.go":                           "package machine\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n",
		"core/machine/machine/specs/standin/standin.go":                 "package standin\n\nimport _ \"os\"\n",
		"core/machine/image/README.md":                                  outlined("image", "It is image."),
		"core/machine/image/brick.yaml":                                 brick("image", "outline", "needs: [core/machine/machine]\n"),
		"core/machine/setting/README.md":                                bordered("setting", "It is setting."),
		"core/machine/setting/brick.yaml":                               brick("setting", "living", "needs: [core/kernel/call, core/machine/machine]\n"),
		"core/machine/setting/contract/set.go":                          "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/machine/setting/internal/application/set.go":              "package application\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/core/machine/machine/contract\"\n\t_ \"spwn.sh/core/machine/setting/contract\"\n)\n",
		"core/machine/setting/composition.go":                           "package setting\n\nimport _ \"spwn.sh/core/machine/setting/internal/application\"\n",
		"core/engine/engine/README.md":                                  bordered("engine", "It is engine."),
		"core/engine/engine/brick.yaml":                                 brick("engine", "living", engineBrick),
		"core/engine/engine/contract/extensions.go":                     "package contract\n\n" + soundPage,
		"core/engine/engine/composition.go":                             "package engine\n\nimport (\n\t_ \"spwn.sh/core/engine/host\"\n\t_ \"spwn.sh/core/kernel/call\"\n)\n",
		"core/engine/engine/internal/infrastructure/process/process.go": "package process\n\nimport (\n\t\"os\"\n\n\t_ \"go.yaml.in/yaml/v3\"\n)\n\nvar _, _ = os.LookupEnv(\"SPWN_ENGINE_HYPERVISOR\")\n",
		"core/engine/engine/specs/engine_test.go":                       "package specs_test\n\nimport (\n\t_ \"spwn.sh/core/engine/engine\"\n\t_ \"spwn.sh/extensions/example\"\n)\n",

		"core/agent/README.md":                           bordered("core/agent", "It is core/agent."),
		"core/agent/zone.yaml":                           zone("core/agent", "imports: [core/kernel, core/extension, core/engine, core/machine]\n", "space: agent\n"),
		"core/os/README.md":                              bordered("core/os", "It is core/os."),
		"core/os/zone.yaml":                              zone("core/os", osZone),
		"core/os/project/README.md":                      outlined("project", "It is project."),
		"core/os/project/brick.yaml":                     brick("project", "outline"),
		"core/agent/agent/README.md":                     bordered("agent", "It is agent."),
		"core/agent/agent/brick.yaml":                    brick("agent", "living", "needs: [core/kernel/call, core/machine/machine]\n"),
		"core/agent/agent/contract/place.go":             "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/agent/agent/internal/application/place.go": "package application\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n",

		"primitives/README.md":                                         bordered("primitives", "It is primitives."),
		"primitives/zone.yaml":                                         zone("primitives", "imports: [core/kernel]\n", "standalone: true\n"),
		"primitives/flow/README.md":                                    outlined("flow", "It is flow."),
		"primitives/flow/brick.yaml":                                   brick("flow", "outline"),
		"primitives/board/README.md":                                   bordered("board", "It is board."),
		"primitives/board/brick.yaml":                                  brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [board.post]\n    inputs: {board.post: []}\n    refuses: {board.post: []}\n    pages: [thread]\n"),
		"primitives/board/contract/post.go":                            "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"primitives/board/internal/domain/board.go":                    "package domain\n\nimport _ \"spwn.sh/primitives/board/contract\"\n",
		"primitives/board/internal/application/board.go":               "package application\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n",
		"primitives/board/internal/infrastructure/files/files.go":      "package files\n\nimport (\n\t_ \"os\"\n\t_ \"spwn.sh/primitives/board/internal/application\"\n)\n",
		"primitives/board/internal/infrastructure/files/files_test.go": "package files_test\n\nimport _ \"spwn.sh/primitives/board/specs/gatewaytest\"\n",
		"primitives/board/specs/gatewaytest/messages.go":               "package gatewaytest\n\nimport _ \"spwn.sh/primitives/board/internal/application\"\n",
		"primitives/board/specs/fake/fake.go":                          "package fake\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n",
		"primitives/board/specs/fake/fake_test.go":                     "package fake_test\n\nimport (\n\t_ \"spwn.sh/primitives/board/specs/gatewaytest\"\n\t_ \"spwn.sh/primitives/board/specs/fake\"\n)\n",
		"primitives/board/composition.go":                              "package board\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/files\"\n",
		"primitives/board/specs/board_test.go":                         "package specs_test\n\nimport (\n\t_ \"spwn.sh/primitives/board\"\n\t_ \"spwn.sh/primitives/board/specs/fake\"\n)\n",
		"primitives/board/display/contract.ts":                         "export interface Thread {}\n",
		"primitives/board/display/thread.ts":                           "import type { Thread } from './contract';\nimport { tone } from '../../../ui/theme/package/src/tone';\n",

		"primitives/spec/README.md":                                 bordered("spec", "It is spec."),
		"primitives/spec/brick.yaml":                                strings.Replace(brick("spec", "living"), "language: go", "language: typescript", 1),
		"primitives/spec/package/src/index.ts":                      "export { check } from './internal/application/check';\n",
		"primitives/spec/package/src/contract/finding.ts":           "export interface Finding {}\n",
		"primitives/spec/package/src/internal/domain/rule.ts":       "import type { Finding } from '../../contract/finding';\n",
		"primitives/spec/package/src/internal/application/check.ts": "import { rule } from '../domain/rule';\n",
		"primitives/spec/package/src/internal/domain/rule.test.ts":  "import { check } from '../../index';\n",

		"extensions/README.md":                                       bordered("extensions", "It is extensions."),
		"extensions/zone.yaml":                                       zone("extensions", "imports: [core/extension]\n", "extensions: true\n", "specimen: example\n"),
		"extensions/example/README.md":                               bordered("example", "It is example."),
		"extensions/example/extension.yaml":                          manifest("example"),
		"extensions/example/extension.go":                            "package example\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n",
		"extensions/accounts/README.md":                              bordered("accounts", "It is accounts."),
		"extensions/accounts/extension.yaml":                         manifest("accounts", accountsManifest),
		"extensions/accounts/extension.go":                           accountsValue,
		"extensions/accounts/contract/list.go":                       "package contract\n\nimport _ \"spwn.sh/core/extension\"\n",
		"extensions/accounts/internal/domain/signin.go":              "package domain\n\nimport _ \"strings\"\n",
		"extensions/accounts/internal/application/signins.go":        "package application\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts/contract\"\n\t_ \"spwn.sh/extensions/accounts/internal/domain\"\n)\n",
		"extensions/accounts/internal/infrastructure/local/local.go": "package local\n\nimport _ \"os\"\n",
		"extensions/accounts/specs/fake/fake.go":                     "package fake\n",
		"extensions/accounts/specs/accounts_test.go":                 "package specs_test\n\nimport (\n\t_ \"spwn.sh/core/engine/specs/extensiontest\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/extensions/accounts/specs/fake\"\n)\n",
		"extensions/accounts/display/contract.ts":                    "export interface SignIns {}\n",
		"extensions/accounts/display/signins.ts":                     "import { definePage } from '@spwn/extension';\nimport type { SignIns } from './contract';\n",
		"extensions/accounts/store/sign-in/gh/entry.yaml":            "kind: sign-in\nname: gh\n",
		"extensions/awake/README.md":                                 outlined("awake", "It is awake."),
		"extensions/awake/extension.yaml":                            strings.Replace(manifest("awake", "keys: [awake]\npages:\n    - {id: awake, title: Awake, icon: layers, order: 2}\n"), "living", "outline", 1),
		"extensions/awake/extension.go":                              "package awake\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n",
		"extensions/storage/README.md":                               bordered("storage", "It is storage."),
		"extensions/storage/extension.yaml":                          manifest("storage"),
		"extensions/storage/extension.go":                            "package storage\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n",

		"ui/README.md":                      bordered("ui", "It is ui."),
		"ui/zone.yaml":                      zone("ui"),
		"ui/theme/README.md":                bordered("theme", "It is theme."),
		"ui/theme/brick.yaml":               strings.Replace(brick("theme", "living"), "language: go", "language: typescript", 1),
		"ui/theme/package/src/tone.ts":      "export const tone = 'calm';\n",
		"store/README.md":                   bordered("store", "It is store."),
		"store/zone.yaml":                   zone("store", "imports: [core/plugin]\neffects: {purpose: 'It is an effect.'}\nkinds:\n    - {kind: plugins, purpose: 'It is plugins.', owner: core/machine/setting, status: living}\n"),
		"store/store.go":                    "package store\n\nimport (\n\t_ \"spwn.sh/core/plugin\"\n\t_ \"spwn.sh/store/plugins/timezone\"\n)\n",
		"store/plugins/README.md":           readme("plugins", "It is plugins."),
		"store/plugins/timezone/entry.yaml": "kind: plugin\nname: timezone\nsummary: 'The clock.'\nsettings:\n    - {name: timezone, summary: 'The zone.', effect: true}\n",
		"store/plugins/timezone/effect.go":  "package timezone\n\nimport _ \"spwn.sh/core/plugin\"\n",

		"app/README.md":                                 bordered("app", "It is app."),
		"app/program.yaml":                              "program: spwn\npurpose: 'It is app.'\nstatus: living\nlanguage: go\n" + programBrick,
		"app/extensions.go":                             "package app\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/extensions/storage\"\n)\n",
		"app/program.go":                                "package app\n\nimport (\n\t_ \"spwn.sh/core\"\n\t_ \"spwn.sh/primitives/board\"\n)\n",
		"app/cli/main.go":                               "package main\n\nimport (\n\t_ \"spwn.sh/app\"\n\t_ \"spwn.sh/core/kernel/command\"\n)\n",
		"app/specs/home_test.go":                        "package specs_test\n\nimport _ \"os/exec\"\n",
		"app/specs/story_test.go":                       "package specs_test\n\nimport _ \"spwn.sh/core/machine/machine/specs/standin\"\n\nconst story = \"accounts list dev\"\n",
		"app/cli/README.md":                             bordered("cli", "It is cli."),
		"app/cli/face.yaml":                             hostOf("cli", "living"),
		"app/cli/commands.yaml":                         soundCommands,
		"app/cli/messages.yaml":                         soundMessages,
		envelopeFile:                                    soundEnvelope,
		"app/cli/specs/stories/pending.txt":             soundPending,
		"app/cli/specs/stories/board/post.spec.yaml":    soundStory,
		"extensions/accounts/specs/stories/pending.txt": "command accounts list\nrefusal accounts list not-open\n",
		"app/desktop/README.md":                         bordered("desktop", "It is desktop."),
		"app/desktop/face.yaml":                         strings.Replace(hostOf("desktop", "living"), "language: go", "language: typescript", 1),
		"app/desktop/vitest.config.ts":                  "import { vitestConfig } from '@jterrazz/test/vitest';\n",
		"app/desktop/src/window.ts":                     "import type { Ask } from '@spwn/extension';\nimport { pages } from './pages.generated';\n",
		"app/desktop/src/pages.generated.ts":            "import { signins } from '../../../extensions/accounts/display/signins';\n",
	}
}

// value: the sound tree with the extension whose name is the word this tree marks its test-only code with: an outline
// a program lists, and the fake of its own proofs.
func markerNamed(f map[string]string) {
	f["extensions/specs/README.md"] = outlined("specs", "It is specs.")
	f["extensions/specs/extension.yaml"] = strings.Replace(manifest("specs"), "living", "outline", 1)
	f["extensions/specs/extension.go"] = "package specs\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n"
	f["extensions/specs/specs/fake/fake.go"] = "package fake\n"
	f["app/extensions.go"] = "package app\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/extensions/specs\"\n\t_ \"spwn.sh/extensions/storage\"\n)\n"
}

func TestTheSoundFixtureKeepsEveryRule(t *testing.T) {
	for name, violations := range judge(t, sound()) {
		if len(violations) > 0 {
			t.Errorf("%s: %q", name, violations)
		}
	}
}

func judge(t *testing.T, files map[string]string) map[string][]string {
	t.Helper()
	return judgeOn(t, files, "")
}

// value: what every rule says of a tree whose cases are judged by the run on fake systems the fixture that breaks
// this hands, else by each document's own.
func judgeOn(t *testing.T, files map[string]string, breaks string) map[string][]string {
	t.Helper()
	fsys := fstest.MapFS{}
	for name, content := range files {
		fsys[name] = &fstest.MapFile{Data: []byte(content)}
	}
	tree, err := skeleton.Load(fsys)
	if err != nil {
		t.Fatal(err)
	}
	if run, handed := effects[breaks]; handed {
		tree.Effects = &run
	}
	verdict := map[string][]string{}
	for _, rule := range skeleton.Rules {
		verdict[rule.Name] = rule.Check(tree)
	}
	return verdict
}

const (
	described    = "a folder is its README and its declaration"
	anatomy      = "a brick holds only the names of the anatomy"
	emptiness    = "an outline is its README and its declaration, a living unit holds code"
	placed       = "everything that is replaced has a row"
	zoneOrder    = "zones import downward only"
	spaces       = "the three spaces lean one way"
	under        = "the engine names no brick of a space"
	handed       = "only one file names the bricks of the spaces"
	surfaces     = "an API is a surface and holds no holder"
	doors        = "one door per real system"
	custody      = "an extension keeps nothing only the owner can redo"
	lockdown     = "the proof of lockdown is the hypervisor's"
	spaced       = "an extension declares its space"
	standalone   = "a primitive needs no brick"
	acyclic      = "no cycle of needs"
	nouns        = "one noun, one owner"
	contracts    = "a brick reaches another through its contract, and only if it needs it"
	layers       = "layers import leftward only"
	purity       = "a contract and a domain do no I/O"
	vocabulary   = "a contract, a domain and an application speak the vocabulary of the kernel"
	adapters     = "only the composition root names an adapter"
	unproved     = "product code never imports test code"
	marked       = "test-only code lives in the marked places"
	attested     = "a case of a fake system is attested or pending"
	fenced       = "a proof reaches no real machine and no network"
	imports      = "an extension imports the API, the standard library and itself"
	oneValue     = "an extension exports one value"
	world        = "an extension reaches the world through its grants"
	unnamed      = "only the list of a program names an extension"
	environment  = "only the adapter of the configuration reads the environment"
	configured   = "a configuration key is no setting and no key of a Machinefile"
	displayed    = "a display never fetches"
	paged        = "a page is blocks or code"
	twinned      = "the API has one number in both languages"
	enveloped    = "`--json` answers one envelope"
	blocked      = "the blocks of a page are one list"
	treed        = "the tree is one shape in both languages"
	iconed       = "a page says an icon of the list and a place of its own"
	twinShapes   = "a block and a page are one shape in both languages"
	faces        = "a face holds no rule"
	scriptLayers = "TypeScript keeps the same layers"
	twins        = "a generated type has no twin written by hand"
	stored       = "the store is entries, each declared"
	manifests    = "the document of a plugin is a manifest of the plugin API"
	supported    = "every property of a document is proved or pending"
	owedAlone    = "a proof names what its document owes"
	shrinking    = "the pending list only shrinks"
	truthful     = "a case proves what it claims"
	retiredApart = "what is retired is kept apart"
	held         = "every described document is held to its proofs"
	// value: one true case of the manifest, as a fixture writes it: a document with no kind, and the refusal it is
	// read with.
	noKind     = "- does: 'no kind'\n  proves: ['. no-kind']\n  given: \"name: clock\\nsummary: 'The clock.'\\nsettings:\\n    - {name: zone, summary: 'The zone.'}\\n\"\n  says: ['1:1: it has no `kind`: a plugin opens with `kind: plugin`']\n"
	packages   = "the code of a plugin imports the plugin API alone"
	features   = "an extension is a feature, never a thing a machine can have"
	nested     = "the store nests one way"
	worded     = "the tree says plugin"
	apart      = "the skeleton imports nothing it replaces"
	silent     = "the skeleton never points back"
	unshared   = "the engine of this tree names nothing the released engine owns"
	bridged    = "what is replaced is reached through the bridges of one table"
	composed   = "a bridge is an adapter the composition alone names"
	commanded  = "a command is its call, name for name, and a call is commanded"
	shadowed   = "a word of the command line has one owner"
	machinery  = "an extension says how each of its calls is commanded"
	optioned   = "an option is offered by a mark of its call"
	reach      = "a call is local unless marked"
	storied    = "every command, option, refusal and sentence has a story"
	presented  = "a presenter imports no call"
	nounless   = "the generic UI names no noun"
	undecided  = "a presenter decides nothing"
	drawn      = "every call of the core is drawn, or waits"
	readers    = "who reads a stream is read from a closed list"
	flow       = "a command crosses its face one way"
	mute       = "what draws does no input and no output"
	data       = "`--json` is the data, never the drawing"
	sentences  = "no code of the command line forms a sentence"
	shaped     = "every call says what it takes"
	refusing   = "every call says what it refuses with"
	questioned = "a call that asks declares its question"
	readable   = "a failure and a finding are written where they are declared"
	toned      = "a row is given a tone, never a colour"
	beside     = "the program keeps its files under one leaf"
	recorded   = "a kept record has one owner"
	// value: a failure of the sound tree, whole, and the file a brick declares one in.
	goneFile = "core/machine/machine/contract/errors.go"
	gone     = "package contract\n\nvar Gone = failure.Mode{\n\tCode:   \"machines.gone\",\n\tType:   failure.Refused,\n\tWhen:   \"the machine is gone\",\n\tRepair: \"list them\",\n}\n"
	// value: the command line of the sound tree: a command per call a brick declares, one that is no call, the one
	// sentence it says by itself, the one story it tells, and the list of what waits for its story.
	soundCommands = "commands:\n    - {name: machines list, group: machine}\n    - {name: board post, group: os}\n    - {name: open, group: spwn, closed: true, because: 'It starts the app.'}\n"
	soundMessages = "messages:\n    - {id: not-open, exit: 3, says: 'Spwn is not open.'}\nexits:\n    - {code: 0, means: 'Done.'}\n    - {code: 3, means: 'Spwn is not open.'}\ntones:\n    - {name: quiet, means: 'It matters less.'}\nwords:\n    - {id: aside, says: 'meanwhile', leads: 'An aside.'}\n" + soundSlots
	soundSlots    = "envelope:\n    - {key: data, holds: 'The document.'}\n    - {key: citation, holds: 'Where it is read.', empty: true}\n"
	soundNotice   = "package page\n\nfunc (Notice) block() string { return \"notice\" }\n\ntype (\n\tNotice struct {\n\t\tAction Button `json:\"action,omitempty\"`\n\t\tDetail string `json:\"detail\"`\n\t}\n)\n"
	soundPage     = "type Page struct {\n\tID string `json:\"id\"`\n}\n"
	soundIcons    = "package page\n\ntype Icon string\n\nconst (\n\tKeyIcon    Icon = \"key\"\n\tLayersIcon Icon = \"layers\"\n)\n"
	soundEnvelope = "package data\n\ntype envelope struct {\n\tData     any  `json:\"data\"`\n\tCitation *int `json:\"citation\"`\n}\n"
	envelopeFile  = "app/cli/infrastructure/outbound/data/json.go"
	// value: a table of presenters that draws one call of the sound tree, and the pending list of the others.
	soundPresenters   = "package presenter\n\nvar presenters = map[string]func(any) bool{\n\t\"machines.list\": fleet,\n}\n"
	soundDrawnPending = "board.post\n"
	soundStory        = "description: 'A message is posted to a channel.'\nruns:\n    - command: 'board post dev hello'\n      exit: 0\n      stdout: |\n          posted\n"
	soundPending      = "command machines list\nrefusal machines list not-open\nrefusal board post not-open\ncommand open\nmessage not-open\nword aside\nexit 3\noption --json\noption --quiet\noption --on\noption --help\noption --version\n"
	owners            = "the migration map gives every path one owner"
)

type fixture struct {
	rule   string
	breaks string
	do     func(files map[string]string)
	says   string
	// value: the title the crossing carries on the page of the borders; empty for a fixture the page leaves out.
	shown string
}

// value: the run on fake systems a fixture's cases are judged by, named by what the fixture breaks, nil for none; a
// fixture not named here is judged by the run each document is handed.
var effects = map[string]func(document []byte) error{
	"a proof on a system claimed with no run on one":          nil,
	"a run on a system that stays green without the property": func([]byte) error { return nil },
	"a run on a system that sees a word written, never which": installs(""),
	"a pending line a run on a system already proves":         installs("cask"),
}

// value: a fake system that installs the ways an app gives, and answers whether it was handed this one; any way, for
// nothing.
func installs(way string) func(document []byte) error {
	return func(document []byte) error {
		read, _, refusals := plugin.Document.Parse("entry.yaml", document)
		switch {
		case len(refusals) > 0:
			return refusals
		case read.App == nil || len(read.App.Installs) == 0:
			return fmt.Errorf("no way was installed")
		case way != "" && !slices.Contains(read.App.Installs, way):
			return fmt.Errorf("the ways installed are %v, and `%s` is not one", read.App.Installs, way)
		}
		return nil
	}
}

const installsCask = "- does: 'a tool that gives casks'\n  proves: ['app.installs effect']\n  given: \"kind: plugin\\nname: tool\\nsummary: 'A tool.'\\napp:\\n    installs: [cask]\\n    methods:\\n        - {os: macos, cask: tool}\\n\"\n  says: []\n"

var fixtures = []fixture{
	{described, "a purpose of two sentences", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = strings.Replace(f["primitives/flow/brick.yaml"], "It is flow.", "It is flow. It grows.", 1)
		f["primitives/flow/README.md"] = readme("flow", "It is flow. It grows.")
	}, "primitives/flow: its purpose is not one sentence", ""},
	{described, "a README that says something else than the declaration", func(f map[string]string) {
		f["primitives/flow/README.md"] = readme("flow", "It is something else.")
	}, "primitives/flow/README.md: does not open with its title and its purpose, word for word", ""},
	{described, "an outline that does not say its contract", func(f map[string]string) {
		f["core/machine/image/README.md"] = readme("image", "It is image.") + "\nAnd a plan.\n"
	}, "core/machine/image/README.md: an outline says its contract in three lines", "An outline says no contract"},
	{described, "a face with no declaration", func(f map[string]string) {
		delete(f, "app/desktop/face.yaml")
	}, `app/desktop/face.yaml: declares the face ""`, ""},
	{described, "a home decided by no one the rule knows", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] += "decided-by: someone\n"
	}, `core/machine/image/brick.yaml: decided-by "someone"`, ""},
	{described, "a kind of the source with no README", func(f map[string]string) {
		delete(f, "store/plugins/README.md")
	}, "store/plugins/README.md: does not open with its title and its purpose", ""},
	{described, "a unit beside the zones whose README says something else", func(f map[string]string) {
		f["docs/guides/README.md"] = readme("guides", "It is something else.")
	}, "docs/guides/README.md: does not open with its title and its purpose", ""},
	{described, "a live brick that does not say what it never does", func(f map[string]string) {
		f["primitives/board/README.md"] = readme("board", "It is board.") + "\n## Owns\n\n- Channels.\n"
	}, "primitives/board/README.md: does not say what it owns and what it never does", ""},
	{described, "an extension that does not say what it never does", func(f map[string]string) {
		f["extensions/storage/README.md"] = readme("storage", "It is storage.")
	}, "extensions/storage/README.md: does not say what it owns and what it never does", ""},
	{described, "an extension with no manifest", func(f map[string]string) {
		delete(f, "extensions/storage/extension.yaml")
	}, `extensions/storage/extension.yaml: declares the extension ""`, ""},
	{described, "a zone with no README", func(f map[string]string) {
		delete(f, "core/kernel/README.md")
	}, "core/kernel/README.md: does not open with its title and its purpose", ""},
	{described, "a folder of zones with no README", func(f map[string]string) {
		delete(f, "core/README.md")
	}, "core/README.md: a folder of zones opens with its title", ""},
	{described, "a state outside the closed list", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "soon")
	}, `primitives/flow/brick.yaml: status "soon"`, ""},
	{described, "a brick of the kernel with no ring", func(f map[string]string) {
		f["core/kernel/call/brick.yaml"] = brick("call", "living")
	}, "core/kernel/call/brick.yaml: a brick of the kernel, and only one, declares its ring", ""},
	{described, "a part that lives nowhere", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "home: [core/machine]", "home: [core/moon]", 1)
	}, "product.yaml: the part Machines lives in core/moon, which is no zone and no brick", ""},

	{anatomy, "a name the anatomy does not know", func(f map[string]string) {
		f["primitives/board/helpers/x.go"] = "package helpers\n"
	}, "primitives/board/helpers: not a name of the anatomy", ""},
	{anatomy, "a folder of internal that is no layer", func(f map[string]string) {
		f["primitives/board/internal/utils/x.go"] = "package utils\n"
	}, "primitives/board/internal/utils: not a layer", ""},
	{anatomy, "a folder of a zone that is no brick", func(f map[string]string) {
		f["primitives/notes/x.md"] = "soon\n"
	}, "primitives/notes: neither a brick nor a name its zone declares", ""},
	{anatomy, "a folder of core that is no zone", func(f map[string]string) {
		f["core/shared/x.go"] = "package shared\n"
	}, "core/shared: sits among zones and is not one", ""},
	{anatomy, "a folder of the API it does not declare", func(f map[string]string) {
		f["core/extension/plugins/x.go"] = "package plugins\n"
	}, "core/extension/plugins: neither a brick nor a name its zone declares", ""},
	{anatomy, "a folder an extension may not hold", func(f map[string]string) {
		f["extensions/storage/composition/x.go"] = "package composition\n"
	}, "extensions/storage/composition: not a name of the anatomy", ""},
	{anatomy, "a second list in a program", func(f map[string]string) {
		f["app/composition/more.go"] = "package composition\n"
	}, "app/composition: not a name of the anatomy", ""},

	{emptiness, "code in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/contract/run.go"] = "package contract\n"
	}, "primitives/flow/contract/run.go: inside an outline, which holds its README and its declaration alone", "Code enters an outline"},
	{emptiness, "a brick declared living with no code", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "living")
	}, "primitives/flow: declared living, and holds no code", ""},
	{emptiness, "an outline of an extension that holds a layer", func(f map[string]string) {
		f["extensions/awake/internal/domain/guard.go"] = "package domain\n"
	}, "extensions/awake/internal/domain/guard.go: inside an outline", ""},
	{emptiness, "a face declared living with no code", func(f map[string]string) {
		delete(f, "app/cli/main.go")
		delete(f, envelopeFile)
	}, "app/cli: declared living, and holds no code", ""},

	{zoneOrder, "a Machine brick that needs an Agent brick", func(f map[string]string) {
		f["core/machine/setting/brick.yaml"] = brick("setting", "living", "needs: [core/kernel/call, core/agent/agent]\n")
	}, "core/machine/setting: needs core/agent/agent, and core/machine does not import core/agent: zones import downward only", ""},
	{zoneOrder, "the API that imports the core it is hosted by", func(f map[string]string) {
		f["core/extension/extension.go"] = "package extension\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, "core/extension/extension.go: imports core/machine/machine/contract, and core/extension does not import core/machine: zones import downward only", ""},
	{zoneOrder, "a core brick that imports an extension", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/extensions/storage\"\n"
	}, "core/machine/setting/composition.go: imports extensions/storage, and core/machine does not import extensions: zones import downward only", "The core imports an extension"},
	{zoneOrder, "the specimen imported by code that is no proof", func(f map[string]string) {
		f["core/engine/engine/composition.go"] = "package engine\n\nimport _ \"spwn.sh/extensions/example\"\n"
	}, "core/engine/engine/composition.go: imports extensions/example, and core/engine does not import extensions", ""},
	{zoneOrder, "the engine that imports a brick of a space", func(f map[string]string) {
		f["core/engine/engine/composition.go"] = "package engine\n\nimport _ \"spwn.sh/core/machine/setting\"\n"
	}, "core/engine/engine/composition.go: imports core/machine/setting, and core/engine does not import core/machine: zones import downward only", "The engine names a brick of a space"},
	{zoneOrder, "a primitive that imports the API", func(f map[string]string) {
		f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "primitives/board/composition.go: imports core/extension, and primitives does not import core/extension", ""},
	{zoneOrder, "a need that names no brick", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/tunnels]\n")
	}, "core/machine/image: needs core/machine/tunnels, which is no other brick", ""},
	{zoneOrder, "a zone that imports no zone", func(f map[string]string) {
		f["primitives/zone.yaml"] = zone("primitives", "imports: [kernel]\n", "standalone: true\n")
	}, "primitives/zone.yaml: imports kernel, which is no other zone", ""},
	{zoneOrder, "two zones that import each other", func(f map[string]string) {
		f["core/kernel/zone.yaml"] = zone("core/kernel", "imports: [primitives]\n")
	}, "core/kernel/zone.yaml: imports primitives, which imports it back", ""},

	{spaces, "the Machine space that leans on the Agent space", func(f map[string]string) {
		f["core/machine/zone.yaml"] = zone("core/machine", "imports: [core/kernel, core/extension, core/agent]\n", "space: machine\n")
	}, "core/machine/zone.yaml: imports core/agent: the spaces lean one way, machine <- agent <- os, and the space machine never leans on the space agent", "The Machine space leans on the Agent space"},
	{spaces, "the Agent space that leans on the OS space", func(f map[string]string) {
		f["core/agent/zone.yaml"] = zone("core/agent", "imports: [core/kernel, core/extension, core/machine, core/os]\n", "space: agent\n")
	}, "core/agent/zone.yaml: imports core/os: the spaces lean one way, machine <- agent <- os, and the space agent never leans on the space os", ""},
	{spaces, "the API of extensions that imports a space", func(f map[string]string) {
		f["core/extension/zone.yaml"] = strings.Replace(f["core/extension/zone.yaml"], "imports: [core/kernel]", "imports: [core/kernel, core/machine]", 1)
	}, "core/extension/zone.yaml: imports core/machine, a space: what a space stands on, the kernel, an API or a zone a space imports, imports no space", "An API imports a space"},
	{spaces, "the kernel that imports a space", func(f map[string]string) {
		f["core/kernel/zone.yaml"] = zone("core/kernel", "imports: [core/agent]\n")
	}, "core/kernel/zone.yaml: imports core/agent, a space", ""},
	{spaces, "the primitives, which the OS space composes, that import a space", func(f map[string]string) {
		f["primitives/zone.yaml"] = zone("primitives", "imports: [core/kernel, core/machine]\n", "standalone: true\n")
	}, "primitives/zone.yaml: imports core/machine, a space", ""},
	{spaces, "a space the product does not have", func(f map[string]string) {
		f["core/agent/zone.yaml"] = zone("core/agent", "imports: [core/kernel, core/extension, core/machine]\n", "space: cloud\n")
	}, `core/agent/zone.yaml: space "cloud" is not one of [machine agent os]`, ""},
	{spaces, "a space that is lost", func(f map[string]string) {
		f["core/os/zone.yaml"] = zone("core/os", strings.Replace(osZone, "space: os\n", "", 1))
	}, "product.yaml: the space os is no zone", "A space is lost"},
	{spaces, "a space outside the folder of its name", func(f map[string]string) {
		f["core/os/zone.yaml"] = zone("core/os", strings.Replace(osZone, "space: os\n", "", 1))
		f["primitives/zone.yaml"] = zone("primitives", "imports: [core/kernel]\n", "standalone: true\n", "space: os\n")
	}, "primitives/zone.yaml: the space os lives in core/os", ""},

	{under, "the engine whose zone imports a space", func(f map[string]string) {
		f["core/engine/zone.yaml"] = zone("core/engine", strings.Replace(engineZone, "core/extension]", "core/extension, core/machine]", 1))
	}, "core/engine/zone.yaml: imports core/machine, the space machine: the engine names no brick of a space", "The zone of the engine imports a space"},
	{under, "the engine whose zone imports the primitives", func(f map[string]string) {
		f["core/engine/zone.yaml"] = zone("core/engine", strings.Replace(engineZone, "core/extension]", "core/extension, primitives]", 1))
	}, "core/engine/zone.yaml: imports primitives: the engine stands on the kernel and the APIs alone", ""},
	{under, "a core with no engine", func(f map[string]string) {
		delete(f, "core/engine/zone.yaml")
		f["product.yaml"] = strings.Replace(f["product.yaml"], "core/engine, ", "", 1)
	}, "product.yaml: core/engine is no zone: the core is the kernel, the two APIs, the engine and the three spaces", ""},

	{handed, "a program that reaches into a space", func(f map[string]string) {
		f["app/program.go"] = "package app\n\nimport (\n\t_ \"spwn.sh/core\"\n\t_ \"spwn.sh/core/machine/machine\"\n)\n"
	}, "app/program.go: imports core/machine/machine, a brick of the space machine: only `core/core.go` names the bricks of the spaces", "A program reaches into a space"},
	{handed, "a primitive that reaches the contract of a brick of a space", func(f map[string]string) {
		f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/core/agent/agent/contract\"\n"
	}, "primitives/board/composition.go: imports core/agent/agent/contract, a brick of the space agent", ""},

	{handed, "a primitive that imports the composed core", func(f map[string]string) {
		f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/core\"\n"
	}, "primitives/board/composition.go: imports core: the composed core is a program's to import, and no unit below it", ""},
	{anatomy, "a second file beside the one that composes the core", func(f map[string]string) {
		f["core/spaces.go"] = "package core\n"
	}, "core/spaces.go: sits among zones and is not one", ""},

	{surfaces, "a holder inside the API of extensions", func(f map[string]string) {
		f["core/extension/zone.yaml"] = strings.Replace(f["core/extension/zone.yaml"], "    - package\n", "    - package\n    - host\n", 1)
		f["core/extension/host/host.go"] = "package host\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "core/extension/zone.yaml: holds host: an API is a surface and holds no holder; what holds a part is the engine's", "An API grows a holder"},

	{doors, "a brick of a space that runs a program itself", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"os/exec\"\n"
	}, "core/machine/machine/composition.go: imports os/exec: a program is run behind core/engine/system alone", "A brick runs a program itself"},
	{doors, "an adapter of a primitive that opens the network", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"net\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports net: the network is opened under core/engine/link, by the face that listens and by the connector that asks it alone", "An adapter opens the network"},
	{doors, "a part of the command line beside its connector that opens the network", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/data/data.go"] = "package data\n\nimport _ \"net\"\n"
	}, "app/cli/infrastructure/outbound/data/data.go: imports net: the network is opened under core/engine/link, by the face that listens and by the connector that asks it alone", ""},
	{doors, "an adapter of an extension that writes a file", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport \"os\"\n\nvar _ = os.WriteFile(\"kept\", nil, 0o600)\n"
	}, "extensions/accounts/internal/infrastructure/local/local.go: says os.WriteFile: a file is written behind core/engine/system alone", ""},
	{doors, "a file of the engine beside the one listed as still outside its door, that writes a file", func(f map[string]string) {
		f["app/engine/log.go"] = "package engine\n\nimport \"os\"\n\nvar _ = os.WriteFile(\"log\", nil, 0o600)\n"
	}, "app/engine/log.go: says os.WriteFile: a file is written behind core/engine/system alone", ""},
	{doors, "a brick that opens a database", func(f map[string]string) {
		f["core/machine/machine/composition.go"] = "package machine\n\nimport _ \"database/sql\"\n"
	}, "core/machine/machine/composition.go: imports database/sql: the database is opened under core/engine/memory alone", ""},
	{doors, "an adapter that came behind its door and kept its line", func(f map[string]string) {
		f["core/machine/setting/internal/infrastructure/files/store.go"] = "package files\n"
	}, "core/machine/setting/internal/infrastructure/files: listed as still outside its door, and reaches no real system: its line leaves the list", ""},

	{custody, "an extension that keeps a chain of steps of its own", func(f map[string]string) {
		f["extensions/accounts/migrations/0001.go"] = "package migrations\n"
	}, "extensions/accounts/migrations/0001.go: an extension keeps nothing only the owner can redo: a folder `migrations` is the engine's", "An extension keeps what only the owner can redo"},
	{custody, "an extension that keeps a vault of its own", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/vault/keys.go"] = "package vault\n"
	}, "extensions/accounts/internal/infrastructure/vault/keys.go: an extension keeps nothing only the owner can redo: a folder `vault` is the engine's", ""},

	{lockdown, "an image whose document claims its own lockdown", func(f map[string]string) {
		f["store/images/ubuntu/entry.yaml"] = "kind: image\nname: ubuntu\nlockdown: proved\n"
	}, "store/images/ubuntu/entry.yaml: says `lockdown`: the proof of lockdown is the hypervisor's, and the document of an image never claims it", "An image claims its own lockdown"},

	{spaced, "an extension that says no space", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] = strings.Replace(manifest("storage"), "space: machine\n", "", 1)
	}, `extensions/storage/extension.yaml: space "": an extension says which space it adds a capability to, one of [machine agent os]`, "An extension says no space"},
	{spaced, "an extension in a space the product does not have", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] = strings.Replace(manifest("storage"), "space: machine", "space: cloud", 1)
	}, `extensions/storage/extension.yaml: space "cloud"`, ""},

	{standalone, "a primitive that needs a primitive", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "outline", "needs: [primitives/board]\n")
	}, "primitives/flow: needs primitives/board, and a brick of primitives needs no brick of it", "A primitive needs another primitive"},

	{acyclic, "two bricks that need each other", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] = brick("machine", "living", "needs: [core/kernel/call, core/machine/image]\n")
	}, "a cycle of needs: core/machine/image -> core/machine/machine -> core/machine/image", ""},

	{nouns, "two bricks of one name", func(f map[string]string) {
		f["core/machine/board/README.md"] = readme("board", "It is board.")
		f["core/machine/board/brick.yaml"] = brick("board", "outline")
	}, "primitives/board: core/machine/board already has that name", ""},
	{nouns, "an extension that takes the name of a brick of the core", func(f map[string]string) {
		f["extensions/setting/README.md"] = bordered("setting", "It is setting.")
		f["extensions/setting/extension.yaml"] = manifest("setting")
		f["extensions/setting/extension.go"] = "package setting\n\nfunc Extension() {}\n"
	}, "extensions/setting: core/machine/setting already has that name", ""},
	{nouns, "a call published under the name of a unit it does not need", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [setting.post]\n")
	}, "primitives/board/brick.yaml: gives setting.post under `setting`, the name of core/machine/setting, which it does not need", ""},

	{contracts, "a brick that imports a neighbour's internal", func(f map[string]string) {
		f["core/agent/agent/internal/application/place.go"] = "package application\n\nimport _ \"spwn.sh/core/machine/machine/internal/application\"\n"
	}, "core/agent/agent/internal/application/place.go: imports core/machine/machine/internal/application: a brick reaches another through its contract alone", "A brick imports a neighbour's `internal`"},
	{contracts, "an import the declaration does not need", func(f map[string]string) {
		f["core/agent/agent/brick.yaml"] = brick("agent", "living", "needs: [core/kernel/call]\n")
	}, "core/agent/agent/internal/application/place.go: imports core/machine/machine, which core/agent/agent/brick.yaml does not need", ""},
	{contracts, "a brick that links another brick whole", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/core/machine/machine\"\n"
	}, "core/machine/setting/composition.go: imports the composition root of core/machine/machine", ""},

	{layers, "a contract that imports its domain", func(f map[string]string) {
		f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n"
	}, "primitives/board/contract/post.go: imports internal/domain: a layer imports only the layers before it", ""},
	{layers, "a domain that imports a gateway of the application", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"spwn.sh/primitives/board/internal/application/gateway\"\n"
	}, "primitives/board/internal/domain/board.go: imports internal/application/gateway: a layer imports only the layers before it", ""},
	{layers, "the application of an extension that imports its adapter", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n"
	}, "extensions/accounts/internal/application/signins.go: imports internal/infrastructure/local: a layer imports only the layers before it", ""},
	{layers, "an adapter that imports the composition root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports .: a layer imports only the layers before it", ""},
	{layers, "code of an extension outside every layer", func(f map[string]string) {
		f["extensions/accounts/store/x.go"] = "package store\n"
	}, "extensions/accounts/store/x.go: in no layer of the brick", ""},

	{purity, "a domain that reads a file", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"os\"\n"
	}, "primitives/board/internal/domain/board.go: imports os: a contract and a domain do no I/O", ""},
	{purity, "the domain of an extension that reads the clock", func(f map[string]string) {
		f["extensions/accounts/internal/domain/signin.go"] = "package domain\n\nimport _ \"time\"\n"
	}, "extensions/accounts/internal/domain/signin.go: imports time: a contract and a domain do no I/O", ""},
	{purity, "a contract that opens a socket", func(f map[string]string) {
		f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"net\"\n"
	}, "primitives/board/contract/post.go: imports net: a contract and a domain do no I/O", ""},

	{vocabulary, "an application that speaks the machinery of the kernel", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call, core/kernel/command]\n", "publishes:\n    calls: [board.post]\n")
		f["primitives/board/internal/application/board.go"] = "package application\n\nimport _ \"spwn.sh/core/kernel/command\"\n"
	}, "primitives/board/internal/application/board.go: imports core/kernel/command, machinery of core", ""},

	{adapters, "an application that names an adapter", func(f map[string]string) {
		f["primitives/board/internal/application/board.go"] = "package application\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/files\"\n"
	}, "primitives/board/internal/application/board.go: imports internal/infrastructure/files: only the composition root names an adapter", ""},
	{adapters, "an adapter that imports another", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/memory/memory.go"] = "package memory\n"
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/memory\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports internal/infrastructure/memory: an adapter never imports another", ""},

	{unproved, "a composition root that links a stand-in of a neighbour", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/core/machine/machine/specs/standin\"\n"
	}, "core/machine/setting/composition.go: imports core/machine/machine/specs/standin: product code never imports test code", "Product code links a stand-in"},
	{unproved, "the value of an extension that links its fake", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = strings.Replace(accountsValue, "internal/infrastructure/local", "specs/fake", 1)
	}, "extensions/accounts/extension.go: imports extensions/accounts/specs/fake: product code never imports test code", ""},
	{unproved, "an adapter that imports the suite of its contract outside its test", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board/specs/gatewaytest\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports primitives/board/specs/gatewaytest: product code never imports test code", ""},
	{unproved, "a face of the program that imports the suite of the API", func(f map[string]string) {
		f["app/cli/main.go"] = "package main\n\nimport _ \"spwn.sh/core/engine/specs/extensiontest\"\n"
	}, "app/cli/main.go: imports core/engine/specs/extensiontest: product code never imports test code", ""},

	{marked, "a fake among the adapters", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/fake/fake.go"] = "package fake\n"
	}, "primitives/board/internal/infrastructure/fake: a folder of test-only code outside a `specs` folder", "A fake sits among the adapters"},
	{marked, "a stand-in at the root of a brick", func(f map[string]string) {
		f["core/machine/machine/standin/standin.go"] = "package standin\n"
	}, "core/machine/machine/standin: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a suite beside the gateway it proves, which a test alone imports", func(f map[string]string) {
		f["primitives/board/internal/application/gateway/gatewaytest/messages.go"] = "package gatewaytest\n"
		f["primitives/board/internal/infrastructure/files/files_test.go"] = "package files_test\n\nimport _ \"spwn.sh/primitives/board/internal/application/gateway/gatewaytest\"\n"
	}, "primitives/board/internal/application/gateway/gatewaytest: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a suite at the root of the API, which a proof alone imports", func(f map[string]string) {
		f["core/extension/extensiontest/suite.go"] = "package extensiontest\n"
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport _ \"spwn.sh/core/extension/extensiontest\"\n"
	}, "core/extension/extensiontest: a folder of test-only code outside a `specs` folder", ""},
	{marked, "a suite whose folder is named otherwise", func(f map[string]string) {
		f["primitives/board/internal/domain/checks/checks.go"] = "package boardtest\n"
		f["primitives/board/internal/domain/board_test.go"] = "package domain_test\n\nimport _ \"spwn.sh/primitives/board/internal/domain/checks\"\n"
	}, "primitives/board/internal/domain/checks: a folder of test-only code outside a `specs` folder", ""},
	{attested, "a case no real run attested and no line lists", func(f map[string]string) {
		f[fakeCase] = fakeCaseSays
	}, fakeCase + ": a case no real run attested on ubuntu-24.04 nor on macos, and no line of " + fakePending + " lists it", "A case claims what no real system answered"},
	{attested, "a case edited by hand after its attestation", func(f map[string]string) {
		attestedOnEach(f)
		f[fakeRows] = attestation(strings.Replace(fakeCaseSays, "gpgsign true", "gpgsign false", 1), ubuntuImage)
	}, fakeCase + ": a case no real run attested on ubuntu-24.04, and no line of " + fakePending + " lists it", ""},
	{attested, "a case attested on one of the two systems that have its program", func(f map[string]string) {
		attestedOnEach(f)
		delete(f, fakeRowsMac)
	}, fakeCase + ": a case no real run attested on macos, and no line of " + fakePending + " lists it", "A case is attested on one system of two"},
	{attested, "a line a real run attested", func(f map[string]string) {
		attestedOnEach(f)
		f[fakePending] = "programs/git/cases/get.spec.yaml\n"
	}, fakePending + ": programs/git/cases/get.spec.yaml: attested by a real run on each system that has git, so its line leaves the list", ""},
	{attested, "a line with no case", func(f map[string]string) {
		f[fakePending] = "programs/git/cases/gone.spec.yaml\n"
	}, fakePending + ": programs/git/cases/gone.spec.yaml: no case has that path, so its line leaves the list", ""},
	{attested, "a line written twice", func(f map[string]string) {
		f[fakeCase] = fakeCaseSays
		f[fakePending] = "programs/git/cases/get.spec.yaml\nprograms/git/cases/get.spec.yaml\n"
	}, fakePending + ": programs/git/cases/get.spec.yaml: written twice", ""},
	{fenced, "the proof of an extension that runs a program", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t_ \"os/exec\"\n\t_ \"spwn.sh/extensions/accounts\"\n)\n"
	}, "extensions/accounts/specs/accounts_test.go: imports os/exec: a proof reaches no real machine and no network; it runs on the fakes it is handed", "A proof runs a real program"},
	{fenced, "the test of an adapter that opens the network", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files_test.go"] = "package files_test\n\nimport (\n\t_ \"net/http\"\n\t_ \"spwn.sh/primitives/board/specs/gatewaytest\"\n)\n"
	}, "primitives/board/internal/infrastructure/files/files_test.go: imports net/http: a proof reaches no real machine and no network; it runs on the fakes it is handed", ""},
	{fenced, "a kit of a marked folder that dials", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/messages.go"] = "package gatewaytest\n\nimport _ \"net\"\n"
	}, "primitives/board/specs/gatewaytest/messages.go: imports net: a proof reaches no real machine and no network; it runs on the fakes it is handed", ""},
	{fenced, "a listed proof that no longer runs the program", func(f map[string]string) {
		f["app/specs/home_test.go"] = "package specs_test\n"
	}, "app/specs/home_test.go: listed as a proof that runs the built program, and imports none of os/exec, net, net/http: its line leaves the list", ""},

	{imports, "an extension that imports a brick of the core", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, "extensions/accounts/internal/application/signins.go: imports spwn.sh/core/machine/machine/contract: an extension imports the API (core/extension), the standard library and itself", "An extension imports a brick of the core"},
	{imports, "an extension that imports another", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nimport _ \"spwn.sh/extensions/accounts/contract\"\n\nfunc Extension() {}\n"
	}, "extensions/storage/extension.go: imports extensions/accounts/contract: an extension never imports another", "An extension imports another extension"},
	{imports, "an extension that imports the kernel", func(f map[string]string) {
		f["extensions/accounts/contract/list.go"] = "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "extensions/accounts/contract/list.go: imports spwn.sh/core/kernel/call: an extension imports the API", ""},
	{imports, "an extension that imports how the core hosts it", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = "package accounts\n\nimport _ \"spwn.sh/core/engine/host\"\n\nfunc Extension() {}\n"
	}, "extensions/accounts/extension.go: imports spwn.sh/core/engine/host: an extension imports the API", ""},
	{imports, "an extension that imports a library", func(f map[string]string) {
		f["extensions/accounts/internal/domain/signin.go"] = "package domain\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "extensions/accounts/internal/domain/signin.go: imports go.yaml.in/yaml/v3: an extension imports the API", ""},
	{imports, "code of an extension that is no proof and imports the suite", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = "package accounts\n\nimport _ \"spwn.sh/core/engine/specs/extensiontest\"\n\nfunc Extension() {}\n"
	}, "extensions/accounts/extension.go: imports spwn.sh/core/engine/specs/extensiontest: an extension imports the API", ""},

	{oneValue, "an extension that exports a second function", func(f map[string]string) {
		f["extensions/storage/extension.go"] += "\nfunc Reset() {}\n"
	}, "extensions/storage: exports [Extension Reset]: an extension exports one value", "An extension exports something beside its value"},
	{oneValue, "an extension that exports a variable", func(f map[string]string) {
		f["extensions/storage/more.go"] = "package storage\n\nvar Default = 1\n"
	}, "extensions/storage: exports [Extension Default]: an extension exports one value", ""},
	{oneValue, "an extension that exports nothing", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nfunc extension() {}\n"
	}, "extensions/storage: exports []: an extension exports one value", ""},

	{world, "the application of an extension that runs a command by itself", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] = "package application\n\nimport _ \"os/exec\"\n"
	}, "extensions/accounts/internal/application/signins.go: imports os/exec: the contract, the domain and the application of an extension reach a machine through the handle", "An extension runs a command without the handle"},
	{world, "an adapter of an extension that opens a socket", func(f map[string]string) {
		f["extensions/accounts/internal/infrastructure/local/local.go"] = "package local\n\nimport _ \"net\"\n"
	}, "extensions/accounts/internal/infrastructure/local/local.go: imports net: no grant opens it to an extension", ""},
	{world, "an adapter that touches the host's files without the grant", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = manifest("accounts", strings.Replace(accountsManifest, ", host-files", "", 1))
	}, "extensions/accounts/internal/infrastructure/local/local.go: imports os: only an adapter of an extension that declares the grant `host-files` touches a file of the host", "An extension touches the host's files without the grant"},
	{world, "the value of an extension that reads the host", func(f map[string]string) {
		f["extensions/storage/extension.go"] = "package storage\n\nimport _ \"os\"\n\nfunc Extension() {}\n"
	}, "extensions/storage/extension.go: imports os: only an adapter of an extension", ""},

	{unnamed, "a brick of the core that names an extension", func(f map[string]string) {
		f["core/machine/setting/internal/application/set.go"] += "\nconst special = \"accounts\"\n"
	}, `core/machine/setting/internal/application/set.go: says "accounts", a name extensions/accounts gives: only the list of a program, ` + "`extensions.go`" + `, names an extension`, "The core names an extension"},
	{unnamed, "the window that names a display", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "if (tab.display === 'signins') {}\n"
	}, `app/desktop/src/window.ts: says "signins", a name extensions/accounts gives`, "The window names a display"},
	{unnamed, "a README of the core that names a tab", func(f map[string]string) {
		f["core/machine/machine/README.md"] += "\nIt shows sign-ins first.\n"
	}, `core/machine/machine/README.md: says "sign-ins", a name extensions/accounts gives`, ""},
	{unnamed, "a second file of a program that names an extension", func(f map[string]string) {
		f["app/program.go"] += "\nconst first = \"storage\"\n"
	}, `app/program.go: says "storage", a name extensions/storage gives`, ""},
	{unnamed, "a primitive that names an extension", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "// storage\n"
	}, `primitives/board/display/thread.ts: says "storage", a name extensions/storage gives`, ""},

	{environment, "the application of an extension that reads a variable", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar endpoint = os.Getenv(\"ACCOUNTS_ENDPOINT\")\n"
	}, "extensions/accounts/internal/application/signins.go: says os.Getenv: only core/engine/engine/internal/infrastructure/process reads the environment", "A unit reads a variable of the environment"},
	{environment, "a brick of the core that reads a variable", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar binary, _ = os.LookupEnv(\"TART\")\n"
	}, "core/machine/machine/composition.go: says os.LookupEnv", ""},
	{environment, "a face that reads its own environment", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "const address = process.env.SPWN_ADDRESS;\n"
	}, "app/desktop/src/window.ts: says process.env", ""},
	{environment, "a display that reads the environment of its bundle", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "const mode = import.meta.env.MODE;\n"
	}, "primitives/board/display/thread.ts: says import.meta.env", ""},
	{environment, "the generic UI of the command line that reads who it prints for", func(f map[string]string) {
		f["app/cli/presentation/ui/colour.go"] = "package ui\n\nimport \"os\"\n\nvar plain = os.Getenv(\"NO_COLOR\")\n"
	}, "app/cli/presentation/ui/colour.go: says os.Getenv", "The command line detects its reader in a second place"},

	{silent, "a page that says the word the Agent space gave up", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in one of its rooms.\n"
	}, `core/agent/README.md: says "rooms", and the skeleton never points back`, ""},

	{commanded, "a command that maps to a call no brick declares", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: machines stop, group: machine}\n"
	}, "app/cli/commands.yaml: `machines stop` is the call machines.stop, which no brick declares", "A command has no call"},
	{commanded, "a call no command reaches", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "    - {name: board post, group: os}\n", "", 1)
	}, "primitives/board/brick.yaml: declares board.post, and no command of app/cli/commands.yaml is `board post`", "A call has no command"},
	{commanded, "a call that keeps the singular of its brick", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] = brick("machine", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [machine.list]\n")
	}, "core/machine/machine/brick.yaml: declares machine.list, and no command of app/cli/commands.yaml is `machine list`", "A call is not named as its command"},
	{commanded, "a command that is no call and does not say why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, ", because: 'It starts the app.'", "", 1)
	}, "app/cli/commands.yaml: `open` is the call engine.open, which no brick declares: declare it, except it with its reason, or say under `because` why it is no call", ""},
	{commanded, "an exception that says no reason", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [board.post, board.read]\n")
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: board.read}\n"
	}, "app/cli/commands.yaml: excepts `overview` as board.read and does not say why", "A command is renamed with no reason"},
	{commanded, "an exception that excepts nothing", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "exceptions:\n    - {command: machines list, call: machines.list, because: 'It lists them.'}\n"
	}, "app/cli/commands.yaml: excepts `machines list` as machines.list, the name it has already", ""},
	{commanded, "an exception for a call a command already is", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: board.post, because: 'It reads the board.'}\n"
	}, "app/cli/commands.yaml: excepts `overview` as board.post, which `board post` is already", ""},
	{commanded, "a command that also asks a call nobody declares", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, also: [machines.watch]}", 1)
	}, "app/cli/commands.yaml: `machines list` also asks machines.watch, which no brick declares", ""},
	{commanded, "the help as a command", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: help, group: spwn, because: 'It lists the commands.'}\n"
	}, "app/cli/commands.yaml: `help` is a word the command line no longer says", "The command line says a retired word"},
	{commanded, "a noun the Agent space no longer says", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: rooms list, group: agent, because: 'It lists them.'}\n"
	}, "app/cli/commands.yaml: `rooms list` is a word the command line no longer says", ""},
	{commanded, "what a program runs, listed in the help", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: spwn, because: 'It holds the core.'}\n"
	}, "app/cli/commands.yaml: `internal engine`: what a program runs and no person types is under the one noun `internal`, in the group of that name", ""},
	{commanded, "a hidden command that is a call of the engine", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: internal, because: 'It holds the core.', also: [machines.list]}\n"
	}, "app/cli/commands.yaml: `internal engine` asks a call: a hidden command starts a process and is no call of the engine", "A hidden command is a call"},
	{commanded, "a hidden command that says no reason", func(f map[string]string) {
		f["app/cli/commands.yaml"] += "    - {name: internal engine, group: internal}\n"
	}, "app/cli/commands.yaml: `internal engine` asks a call: a hidden command starts a process and is no call of the engine", ""},
	{shadowed, "an extension named as a word that stands alone", func(f map[string]string) {
		f["extensions/open/README.md"] = bordered("open", "It is open.")
		f["extensions/open/extension.yaml"] = manifest("open")
	}, "extensions/open/extension.yaml: is named `open`, a word the command line says already: `spwn open`", "An extension takes a word of the command line"},
	{shadowed, "an extension named as a noun of the core", func(f map[string]string) {
		f["extensions/machines/README.md"] = bordered("machines", "It is machines.")
		f["extensions/machines/extension.yaml"] = manifest("machines")
	}, "extensions/machines/extension.yaml: is named `machines`, a word the command line says already: `spwn machines list`", ""},
	{shadowed, "an extension named as the hidden noun", func(f map[string]string) {
		f["extensions/internal/README.md"] = bordered("internal", "It is internal.")
		f["extensions/internal/extension.yaml"] = manifest("internal")
	}, "extensions/internal/extension.yaml: is named `internal`, the hidden noun of the command line", ""},
	{shadowed, "a brick named as a noun another brick gives", func(f map[string]string) {
		f["core/machine/machines/README.md"] = outlined("machines", "It is machines.")
		f["core/machine/machines/brick.yaml"] = brick("machines", "outline")
	}, "core/machine/machines/brick.yaml: is named `machines`, the noun of calls core/machine/machine gives, and gives none of them", "A brick takes the noun of another"},
	{shadowed, "a brick named as a word that stands alone", func(f map[string]string) {
		f["core/engine/open/README.md"] = outlined("open", "It is open.")
		f["core/engine/open/brick.yaml"] = brick("open", "outline")
	}, "core/engine/open/brick.yaml: is named `open`, a word the command line says already: `spwn open`", ""},
	{shadowed, "an extension that gives a command under a noun of the core", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "calls: [accounts.list]", "calls: [accounts.list, machines.sign-in]", 1)
	}, "extensions/accounts/extension.yaml: gives the call machines.sign-in: an extension adds a command under its own noun, `accounts`, and no other", "An extension takes a noun of the core"},
	{commanded, "an outline that owes a call", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    owed: [image.list]\n")
	}, "core/machine/image/brick.yaml: owes image.list: an outline says every call it will give under `calls`", ""},
	{commanded, "a call excused from a command that one reaches", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    uncommanded:\n        machines.list: 'the desktop app'\n"
	}, "core/machine/machine/brick.yaml: says no command reaches machines.list, and one does", ""},

	{machinery, "an extension that gives a call and not how it is commanded", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "calls: [accounts.list]", "calls: [accounts.list, accounts.sign-in]", 1)
	}, "extensions/accounts/extension.yaml: gives accounts.sign-in and does not say how it is commanded", "An extension leaves a command to the generator"},
	{machinery, "an extension that commands a call it neither gives nor owes", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "    - {call: accounts.erase, on: machine}\n"
	}, "extensions/accounts/extension.yaml: says how accounts.erase is commanded, and does not give it: a call it will give is marked `owed`", ""},
	{machinery, "an extension that does not say what a call acts on", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", on: machine", "", 1)
	}, "extensions/accounts/extension.yaml: does not say what accounts.list acts on: one of [machine device agent project]", ""},
	{machinery, "an extension with two bare nouns", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "    - {call: accounts.show, on: machine, bare: true, owed: true}\n"
	}, "extensions/accounts/extension.yaml: says accounts.list and accounts.show are both its bare noun", ""},
	{machinery, "an extension whose read asks before it runs", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, confirms: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list asks before it runs and does not change anything: what asks is marked `plans`", ""},
	{machinery, "an extension that owes a call it gives", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, owed: true", 1)
	}, "extensions/accounts/extension.yaml: owes accounts.list, which it gives", ""},

	{optioned, "a brick whose question is asked of a call it does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    names: [machines.delete]\n"
	}, "core/machine/machine/brick.yaml: says machines.delete asks a name typed, and does not declare it", ""},
	{optioned, "a read that asks before it runs", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    confirms: [machines.list]\n"
	}, "core/machine/machine/brick.yaml: machines.list asks before it runs and is not under `plans`: what asks changes something", "A read asks a question"},
	{optioned, "a watch that changes something", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    plans: [machines.list]\n    watches: [machines.list]\n"
	}, "core/machine/machine/brick.yaml: machines.list answers again at each change and is under `plans`: a watch changes nothing", ""},
	{optioned, "a call for every machine that no paired Mac reaches", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    fans: [machines.list]\n"
	}, "core/machine/machine/brick.yaml: machines.list answers for every machine and is not under `far`: every machine is the ones of the paired Macs too", ""},

	{reach, "a call marked far that the brick does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    far: [machine.stop]\n"
	}, "core/machine/machine/brick.yaml: marks machine.stop as reached from a paired Mac, and does not declare it", ""},
	{reach, "a call of the vault reached from a paired Mac", func(f map[string]string) {
		f["core/engine/vault/README.md"] = outlined("vault", "It is vault.")
		f["core/engine/vault/brick.yaml"] = brick("vault", "outline", "publishes:\n    calls: [vault.list]\n    far: [vault.list]\n")
	}, "core/engine/vault/brick.yaml: marks vault.list as reached from a paired Mac: a call of `vault` is answered to this Mac alone", "A paired Mac reaches the vault"},
	{reach, "a device that clears what is said of itself", func(f map[string]string) {
		f["core/engine/findings/README.md"] = outlined("findings", "It is findings.")
		f["core/engine/findings/brick.yaml"] = brick("findings", "outline", "publishes:\n    calls: [needs.list, needs.clear]\n    far: [needs.list, needs.clear]\n")
	}, "core/engine/findings/brick.yaml: marks needs.clear as reached from a paired Mac: a device never clears what is said of itself", "A device clears what is said of itself"},
	{reach, "a plan of a call the brick does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    plans: [machine.delete]\n"
	}, "core/machine/machine/brick.yaml: says machine.delete can be planned, and does not declare it", ""},
	{reach, "an extension whose call for a device is reached from a paired Mac", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "on: machine", "on: device, far: true", 1)
	}, "extensions/accounts/extension.yaml: marks accounts.list as reached from a paired Mac, and it acts on a device: what acts on this Mac is answered to this Mac alone", ""},

	{storied, "a command with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "command open\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `command open` has no story and no line here", "A command has no story"},
	{storied, "a message with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "message not-open\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `message not-open` has no story and no line here", "A message has no story"},
	{storied, "a story that leaves the slot of the program's name empty", func(f map[string]string) {
		slotted(f, "Spwn is not open. Open it:  open")
	}, "app/cli/specs/stories/pending.txt: `message not-open` has no story and no line here", ""},
	{storied, "a refusal of a command with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "refusal board post not-open\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `refusal board post not-open` has no story and no line here", "A refusal has no story"},
	{storied, "an option every command takes, with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "option --json\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `option --json` has no story and no line here", ""},
	{storied, "an option of one command with no story and no pending line", func(f map[string]string) {
		f["primitives/board/brick.yaml"] += "    plans: [board.post]\n"
	}, "app/cli/specs/stories/pending.txt: `option board post --plan` has no story and no line here", "An option has no story"},
	{storied, "an exit status with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "exit 3\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `exit 3` has no story and no line here", ""},
	{storied, "a failure of the engine with no story and no pending line", func(f map[string]string) {
		f[goneFile] = gone
	}, "app/cli/specs/stories/pending.txt: `failure machines.gone` has no story and no line here", "A sentence of the engine has no story"},
	{storied, "a failure of an extension with no story and no pending line", func(f map[string]string) {
		f["extensions/accounts/contract/errors.go"] = "package contract\n\nvar Out = extension.Mode{\n\tCode:   \"accounts.signed-out\",\n\tType:   extension.Refused,\n\tWhen:   \"nobody is signed in\",\n\tRepair: \"sign in\",\n}\n"
	}, "extensions/accounts/specs/stories/pending.txt: `failure accounts.signed-out` has no story and no line here", ""},
	{storied, "a pending line whose story is told", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] += "command board post\n"
	}, "app/cli/specs/stories/pending.txt: `command board post` is pending, and app/cli/specs/stories/board/post.spec.yaml tells it: the pending list only shrinks", ""},
	{storied, "a pending line that names nothing owed", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] += "command machines fly\n"
	}, "app/cli/specs/stories/pending.txt: says `command machines fly`, which nothing owes", ""},
	{storied, "the command of a living extension with no story and no line", func(f map[string]string) {
		f["extensions/accounts/specs/stories/pending.txt"] = "refusal accounts list not-open\n"
	}, "extensions/accounts/specs/stories/pending.txt: `command accounts list` has no story and no line here", ""},
	{storied, "a story that is an empty file", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = ""
	}, "app/cli/specs/stories/open/opens.spec.yaml: is no story: a story is a document of `@jterrazz/test`, a `description` and `runs`, each a `command` with what it must print", "A story asserts nothing"},
	{storied, "a story whose run asserts nothing", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = "description: 'It opens.'\nruns:\n    - command: 'open'\n"
	}, "app/cli/specs/stories/open/opens.spec.yaml: is no story: a story is a document of `@jterrazz/test`", ""},
	{storied, "a story that runs nothing declared", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = "description: 'It flies.'\nruns:\n    - command: 'machines fly'\n      exit: 5\n      stdout: |\n          flown\n"
	}, "app/cli/specs/stories/open/opens.spec.yaml: tells nothing that is owed: no command, option, refusal, message, exit or failure declared is in its runs", ""},
	{storied, "a refusal whose message nothing declares", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "not-open", "closed", 1)
	}, "app/cli/messages.yaml: declares no message not-open, which `machines list` refuses with", ""},
	{storied, "a sentence with two owners", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "exits:", "    - {id: not-open, exit: 3, says: 'It is closed.'}\nexits:", 1)
	}, "app/cli/messages.yaml: declares the message not-open twice: a sentence has one owner", ""},
	{storied, "a message that exits with a status nothing declares", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "exit: 3", "exit: 4", 1)
	}, "app/cli/messages.yaml: the message not-open exits with 4, which is no status the command line declares", ""},
	{storied, "a word with no story and no pending line", func(f map[string]string) {
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "word aside\n", "", 1)
	}, "app/cli/specs/stories/pending.txt: `word aside` has no story and no line here", ""},
	{storied, "a word that is a message too", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "id: aside", "id: not-open", 1)
	}, "app/cli/messages.yaml: declares the word not-open twice, or as a message too: a word has one owner", ""},

	{sentences, "a message that holds a description in the place of its sentence", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "exits:", "    - {id: declined, exit: 3}\nexits:", 1)
	}, "app/cli/messages.yaml: the message declined holds neither the sentence it says nor, under `owed`, what it must say", "A message has no sentence"},
	{sentences, "a message that both says and owes", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "says: 'Spwn is not open.'", "says: 'Spwn is not open.', owed: 'That it is closed.'", 1)
	}, "app/cli/messages.yaml: the message not-open holds its sentence and says it is owed", ""},
	{sentences, "a word that does not say what it leads", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "leads: 'An aside.'", "leads: ''", 1)
	}, "app/cli/messages.yaml: the word aside does not hold the word it draws and what it leads", ""},
	{sentences, "a presenter that words an empty list", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nconst empty = `No machine yet`\n"
	}, "app/cli/presentation/presenter/machines.go: says `No machine yet`: no code of the command line forms a sentence", ""},
	{sentences, "the entry of the program that words a refusal", func(f map[string]string) {
		f["app/cli/main.go"] += "\nconst refused = \"Not open\"\n"
	}, `app/cli/main.go: says "Not open": no code of the command line forms a sentence`, ""},
	{sentences, "the connector that words a refusal", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nconst refused = \"spwn is not open\"\n"
	}, `app/cli/infrastructure/outbound/engine/socket.go: says "spwn is not open": no code of the command line forms a sentence`, ""},

	{flow, "the parsing of a command that imports what draws", func(f map[string]string) {
		f["app/cli/application/command/parse.go"] = "package command\n\nimport _ \"spwn.sh/app/cli/presentation/ui\"\n"
	}, "app/cli/application/command/parse.go: imports app/cli/presentation/ui: a command crosses its face one way, and what parses and asks knows neither what draws nor what reaches out", "A command is drawn where it is parsed"},
	{flow, "an adapter that imports a presenter", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/draw.go"] = "package terminal\n\nimport _ \"spwn.sh/app/cli/presentation/presenter\"\n"
	}, "app/cli/infrastructure/outbound/terminal/draw.go: imports app/cli/presentation/presenter: an adapter draws the generic UI and knows no presenter, so it knows no noun", ""},
	{flow, "what reaches out that imports what comes in", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nimport _ \"spwn.sh/app/cli/infrastructure/inbound/hidden\"\n"
	}, "app/cli/infrastructure/outbound/engine/socket.go: imports app/cli/infrastructure/inbound/hidden: what reaches out is never started by what comes in", ""},
	{presented, "a presenter that imports the brick behind its document", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/core/machine/machine\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports core/machine/machine: a presenter is handed the documents of a contract, and nothing else of a brick or an extension", "A presenter imports a brick"},
	{presented, "a presenter that imports the internals of an extension", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/extensions/example/internal/domain\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports extensions/example/internal/domain: a presenter is handed the documents of a contract", ""},

	{mute, "the generic UI that opens a file", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"os\"\n"
	}, "app/cli/presentation/ui/table.go: imports os: what draws answers a value, and does no input and no output", "The generic UI writes"},
	{mute, "a presenter that prints", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport \"fmt\"\n\nfunc Draw() { fmt.Println() }\n"
	}, "app/cli/presentation/presenter/machines.go: says fmt.Print: what draws answers a value, and does no input and no output", ""},

	{data, "the JSON form drawn from the document of the UI", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/data/json.go"] = "package data\n\nimport _ \"spwn.sh/app/cli/presentation/ui\"\n"
	}, "app/cli/infrastructure/outbound/data/json.go: imports app/cli/presentation/ui: `--json` is the document a call answered, written as it is, and never a drawing of it", "`--json` serialises a drawing"},
	{data, "a drawing that is serialised", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"encoding/json\"\n"
	}, "app/cli/presentation/ui/table.go: imports encoding/json: a drawing is never serialised; `--json` is the data", ""},

	{nouns, "two bricks that give calls under one noun and do not need each other", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "outline", "publishes:\n    calls: [machines.pin]\n")
	}, "primitives/flow/brick.yaml: gives machines.pin under the noun `machines`, which core/machine/machine gives too: two bricks share a noun only when one needs the other", ""},

	{unproved, "product code that imports the fake of the extension named as the marker", func(f map[string]string) {
		markerNamed(f)
		f["app/program.go"] = "package app\n\nimport (\n\t_ \"spwn.sh/core\"\n\t_ \"spwn.sh/extensions/specs/specs/fake\"\n\t_ \"spwn.sh/primitives/board\"\n)\n"
	}, "app/program.go: imports extensions/specs/specs/fake: product code never imports test code", ""},
	{marked, "a fake at the root of the extension named as the marker", func(f map[string]string) {
		markerNamed(f)
		f["extensions/specs/fake/fake.go"] = "package fake\n"
	}, "extensions/specs/fake: a folder of test-only code outside a `specs` folder", ""},

	{silent, "a page that says the word the Agent space gave up, in the singular", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in its room.\n"
	}, `core/agent/README.md: says "room", a word the product gave up`, ""},
	{silent, "a declaration that says the other word the Agent space gave up", func(f map[string]string) {
		f["core/os/project/brick.yaml"] = strings.Replace(f["core/os/project/brick.yaml"], "It is project.", "It is the world of a project.", 1)
	}, `core/os/project/brick.yaml: says "world", a word the product gave up`, ""},
	{silent, "a brick named with a word the product gave up", func(f map[string]string) {
		f["core/agent/world/README.md"] = outlined("world", "It is here.")
	}, "core/agent/world/README.md: is under a folder named `world`, a word the product gave up", ""},

	{presented, "a presenter that imports the vocabulary of calls", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports core/kernel/call: a presenter imports no call", "A presenter imports a call"},
	{flow, "a presenter that imports what reaches the engine", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"spwn.sh/app/cli/infrastructure/outbound/engine\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports app/cli/infrastructure/outbound/engine: a command crosses its face one way, and what draws knows neither what parses nor what reaches out", ""},
	{presented, "the generic UI that learns a noun", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n"
	}, "app/cli/presentation/ui/table.go: imports core/machine/machine/contract: the generic UI of the command line knows no noun", "The generic UI learns a noun"},
	{presented, "a presenter that imports the kernel beyond its pages", func(f map[string]string) {
		f["app/cli/presentation/presenter/blocks.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/failure\"\n"
	}, "app/cli/presentation/presenter/blocks.go: imports core/kernel/failure: a presenter is handed the documents of a contract", ""},
	{nounless, "the generic UI that names a noun in an identifier", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\ntype MachineRow struct{}\n"
	}, "app/cli/presentation/ui/table.go: names `machine`, a noun of the command line", "The generic UI names a noun"},
	{nounless, "the generic UI that names a noun of an extension in a literal", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nvar heading = \"Accounts\"\n"
	}, "app/cli/presentation/ui/table.go: names `accounts`, a noun of the command line", ""},
	{undecided, "a presenter that counts", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport \"strconv\"\n\nfunc count(d []int) string { return strconv.Itoa(len(d)) }\n"
	}, "app/cli/presentation/presenter/machines.go: says len(: a count is the engine to give", "A presenter counts"},
	{undecided, "a presenter that sizes a list", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc rows(d []int) []string { return make([]string, 0, cap(d)) }\n"
	}, "app/cli/presentation/presenter/machines.go: says cap(: a count is the engine to give", ""},
	{undecided, "a presenter that tests a list for emptiness", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc none(d []int) bool {\n\tfor range d {\n\t\treturn false\n\t}\n\treturn true\n}\n"
	}, "app/cli/presentation/presenter/machines.go: ranges over a list to hold nothing of it", "A presenter tests a list for emptiness"},
	{undecided, "a presenter that sorts", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport _ \"slices\"\n"
	}, "app/cli/presentation/presenter/machines.go: imports slices: a presenter decides nothing", ""},
	{undecided, "a presenter that holds a threshold", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc full(free int) bool { return free <= 8 }\n"
	}, "app/cli/presentation/presenter/machines.go: compares with <=: a presenter decides nothing", ""},
	{drawn, "a call of the core drawn by no presenter", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = ""
	}, "app/cli/presentation/presenter: board.post is drawn by no presenter and waits on no line of pending.txt", "A call of the core is drawn by nothing"},
	{drawn, "a call drawn and pending at once", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = soundDrawnPending + "machines.list\n"
	}, "app/cli/presentation/presenter: machines.list is pending, and presenters.go draws it: the pending list only shrinks", ""},
	{drawn, "a pending call the core does not declare", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = soundDrawnPending + "nope.nothing\n"
	}, "app/cli/presentation/presenter: nope.nothing is no call of the core", ""},
	{readers, "the terminal adapter that reads a variable of its own", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/reader.go"] = "package terminal\n\nimport \"os\"\n\nvar wide = os.Getenv(\"COLUMNS\")\n"
	}, "app/cli/infrastructure/outbound/terminal/reader.go: reads \"COLUMNS\": the terminal adapter reads", "The terminal adapter reads the environment at large"},
	{readers, "the terminal adapter that reads the whole environment", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/reader.go"] = "package terminal\n\nimport \"os\"\n\nvar all = os.Environ()\n"
	}, "app/cli/infrastructure/outbound/terminal/reader.go: says os.Environ: the terminal adapter reads each variable it needs by name", ""},

	{sentences, "the parsing of a command that words a refusal", func(f map[string]string) {
		f["app/cli/application/command/parse.go"] = "package command\n\nconst refused = \"The machine is not there\"\n"
	}, `app/cli/application/command/parse.go: says "The machine is not there": no code of the command line forms a sentence`, "A command forms a sentence"},

	{configured, "a configuration key named like a key of a Machinefile", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "configuration: [signins]\n"
	}, "extensions/accounts/extension.yaml: the configuration key signins has the name of the Machinefile key of extensions/accounts", "A configuration key takes the name of a Machinefile key"},
	{configured, "a configuration key named like a setting of the store", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "configuration: [timezone]\n"
	}, "extensions/accounts/extension.yaml: the configuration key timezone has the name of the setting timezone of store/plugins/timezone", ""},

	{displayed, "a display that calls the engine", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "await fetch('/accounts');\n"
	}, "extensions/accounts/display/signins.ts: says fetch: a display never fetches", "A display fetches"},
	{displayed, "a display that imports a face", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "import { displays } from '../../../app/desktop/src/displays.generated';\n"
	}, "primitives/board/display/thread.ts: imports app/desktop/src/displays.generated: a display imports its own files", ""},
	{displayed, "a display that imports a library", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "import { z } from 'zod';\n"
	}, "extensions/accounts/display/signins.ts: imports zod: a display imports its own files", ""},

	{faces, "the window that imports a domain", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { rule } from '../../../primitives/spec/package/src/internal/domain/rule';\n"
	}, "app/desktop/src/window.ts: imports primitives/spec/package/src/internal/domain/rule: a face holds no rule", ""},
	{faces, "a fourth face of the program", func(f map[string]string) {
		f["app/program.yaml"] = strings.Replace(f["app/program.yaml"], "faces: [cli, desktop]", "faces: [cli, desktop, menubar]", 1)
		f["app/menubar/README.md"] = outlined("menubar", "It is menubar.")
		f["app/menubar/face.yaml"] = hostOf("menubar", "outline")
	}, "app/menubar: a program has three faces, cli, engine, desktop: the window, the Guide and the menu bar are parts of the desktop", ""},
	{faces, "a face that holds a domain", func(f map[string]string) {
		f["app/desktop/src/domain/rule.ts"] = "export const rule = 1;\n"
	}, "app/desktop/src/domain/rule.ts: a face holds no rule, so it holds no `domain/`", ""},
	{emptiness, "Rust in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/main.rs"] = "fn main() {}\n"
	}, "primitives/flow/main.rs: inside an outline, which holds its README and its declaration alone", ""},
	{faces, "the window that imports a library", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { z } from 'zod';\n"
	}, "app/desktop/src/window.ts: imports zod: a face holds no rule", ""},
	{faces, "the application of the desktop that imports the shell", func(f map[string]string) {
		f["app/desktop/src/application/navigation/route.ts"] = "import { invoke } from '@tauri-apps/api/core';\n"
	}, "app/desktop/src/application/navigation/route.ts: imports @tauri-apps/api/core: the API of the shell is imported by `infrastructure/` and the composition alone", "The application of the desktop knows its shell"},
	{faces, "the application of the desktop that imports the renderer", func(f map[string]string) {
		f["app/desktop/src/application/page/state.ts"] = "import { useState } from 'react';\n"
	}, "app/desktop/src/application/page/state.ts: imports react: a page is drawn in `infrastructure/inbound` alone", "The application of the desktop draws"},
	{faces, "an adapter that reaches out and draws", func(f map[string]string) {
		f["app/desktop/src/infrastructure/outbound/shell/macos.ts"] = "import { createRoot } from 'react-dom/client';\n"
	}, "app/desktop/src/infrastructure/outbound/shell/macos.ts: imports react-dom/client: a page is drawn in `infrastructure/inbound` alone", ""},
	{faces, "a test library outside a test", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { render } from '@jterrazz/test';\n"
	}, "app/desktop/src/window.ts: imports @jterrazz/test: a face holds no rule", ""},

	{bridged, "the window that imports what is replaced", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "import { client } from '../../../__legacy__/machines/client';\n"
	}, "app/desktop/src/window.ts: imports __legacy__/machines/client: what is replaced is reached through a bridge of the table alone", "The window imports what is replaced"},
	{bridged, "the package of the API that imports what is replaced", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "export { page } from '../../../../__legacy__/machines/page';\n"
	}, "core/extension/package/src/index.ts: imports __legacy__/machines/page: what is replaced is reached through a bridge of the table alone", ""},
	{bridged, "a bridge that reaches nothing replaced any more", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] = "import type { Engine } from '../../../application/gateway/engine';\n"
	}, bridgePath + ": listed as a bridge to delete at the swap, and reaches nothing replaced: its line leaves the table", ""},

	{composed, "what the owner touches that imports the bridge", func(f map[string]string) {
		bridge(f)
		f["app/desktop/src/infrastructure/inbound/window/tree.ts"] = "import { engine } from '../../outbound/replaced-engine/engine';\n"
	}, "app/desktop/src/infrastructure/inbound/window/tree.ts: imports " + bridgePath + "/engine: a bridge is named by the composition alone", "A part of the desktop names the bridge"},
	{composed, "the application that imports the bridge", func(f map[string]string) {
		bridge(f)
		f["app/desktop/src/application/page/state.ts"] = "import { engine } from '../../infrastructure/outbound/replaced-engine/engine';\n"
	}, "app/desktop/src/application/page/state.ts: imports " + bridgePath + "/engine: a bridge is named by the composition alone", ""},
	{composed, "what the owner touches that imports what stands in for the engine", func(f map[string]string) {
		f["app/desktop/src/infrastructure/inbound/window/tree.ts"] = "import { demoEngine } from '../../outbound/demo/demo';\n"
	}, "app/desktop/src/infrastructure/inbound/window/tree.ts: imports app/desktop/src/infrastructure/outbound/demo/demo: what stands in for the engine is named by the composition alone", "A part of the desktop names what stands in for the engine"},
	{composed, "the application that imports what stands in for the engine", func(f map[string]string) {
		f["app/desktop/src/application/page/state.ts"] = "import { demoEngine } from '../../infrastructure/outbound/demo/demo';\n"
	}, "app/desktop/src/application/page/state.ts: imports app/desktop/src/infrastructure/outbound/demo/demo: what stands in for the engine is named by the composition alone", ""},
	{composed, "a bridge that exports a type of the wire", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] += "export interface Frame { id: string }\n"
	}, bridgePath + "/engine.ts: exports interface Frame: a bridge fills a gateway of the application and exports no type of the wire", "A bridge shows the wire"},
	{composed, "a bridge that passes on what is replaced", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] += "export { frames } from '../../../../../../__legacy__/machines/client';\n"
	}, bridgePath + "/engine.ts: exports from another file: a bridge fills a gateway of the application and exports no type of the wire", ""},
	{composed, "a bridge that fills no gateway", func(f map[string]string) {
		bridge(f)
		f[bridgePath+"/engine.ts"] = "import { client } from '../../../../../../__legacy__/machines/client';\n"
	}, bridgePath + ": fills no gateway: a bridge is an adapter of what `application/gateway` declares", ""},

	{scriptLayers, "a TypeScript contract that imports its domain", func(f map[string]string) {
		f["primitives/spec/package/src/contract/finding.ts"] = "import { rule } from '../internal/domain/rule';\n"
	}, "primitives/spec/package/src/contract/finding.ts: imports internal/domain: a layer imports only the layers before it", ""},
	{scriptLayers, "a TypeScript domain that reads a file", func(f map[string]string) {
		f["primitives/spec/package/src/internal/domain/rule.ts"] += "import { readFileSync } from 'node:fs';\n"
	}, "primitives/spec/package/src/internal/domain/rule.ts: imports node:fs: a contract and a domain do no I/O", ""},
	{scriptLayers, "TypeScript code outside every layer", func(f map[string]string) {
		f["primitives/spec/package/src/helpers/x.ts"] = "export const x = 1;\n"
	}, "primitives/spec/package/src/helpers/x.ts: in no layer of the brick", ""},

	{twins, "a display that declares by hand the type it is handed generated", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "interface SignIns { rows: string[] }\n"
	}, "extensions/accounts/display/signins.ts: declares SignIns, which extensions/accounts/display/contract.ts is handed generated from Go", "TypeScript copies a shape Go owns"},
	{twins, "the window that declares by hand a type of a display of another unit", func(f map[string]string) {
		f["app/desktop/src/window.ts"] += "export type Thread = { messages: string[] };\n"
	}, "app/desktop/src/window.ts: declares Thread, which primitives/board/display/contract.ts is handed generated from Go", ""},

	{stored, "an entry with no manifest", func(f map[string]string) {
		delete(f, "store/plugins/timezone/entry.yaml")
		f["store/plugins/timezone/notes.md"] = "soon\n"
	}, "store/plugins/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{stored, "an entry filed under another kind", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "kind: kit\nname: timezone\n"
	}, "store/plugins/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{stored, "an entry an extension ships under another name", func(f map[string]string) {
		f["extensions/accounts/store/sign-in/gh/entry.yaml"] = "kind: sign-in\nname: github\n"
	}, "extensions/accounts/store/sign-in/gh: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{stored, "an extension that ships entries of a kind it does not declare", func(f map[string]string) {
		f["extensions/accounts/store/setting/timezone/entry.yaml"] = "kind: setting\nname: timezone\n"
	}, "extensions/accounts/store/setting: an extension ships entries of the kinds it declares alone", ""},

	{manifests, "a manifest with a key the plugin API does not have", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "colour: blue\n"
	}, "store/plugins/timezone/entry.yaml:6:1: `colour` is no key of a plugin", "A manifest holds a key its API does not have"},
	{manifests, "a manifest with a key written a letter off", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "sumary: 'The clock.'\n"
	}, "store/plugins/timezone/entry.yaml:6:1: `sumary` is no key of a plugin; the nearest is `summary`", ""},
	{manifests, "a manifest that still carries a number", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "manifest: 2\n" + f["store/plugins/timezone/entry.yaml"]
	}, "store/plugins/timezone/entry.yaml:1:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line", "A manifest still carries a number"},
	{manifests, "a manifest that says no kind", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], "kind: plugin\n", "", 1)
	}, "store/plugins/timezone/entry.yaml:1:1: it has no `kind`: a plugin opens with `kind: plugin`", ""},
	{manifests, "a method that installs an app two ways", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "app:\n    methods:\n        - {os: macos, cask: clock, bun: clock}\n"
	}, "store/plugins/timezone/entry.yaml:8:36: the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask bun script path]", "A method installs an app two ways"},
	{supported, "a proof that is owed, with no case and no pending line", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] = strings.Replace(f["core/plugin/specs/schema/pending.txt"], "plugin permissions effect\n", "", 1)
	}, "core/plugin/specs/schema/pending.txt: `plugin permissions effect` is owed: no case proves it, and no line says it is pending", "A property is neither proved nor pending"},
	{owedAlone, "a pending line for a key the manifest does not have", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] += "plugin colour accepted\n"
	}, "core/plugin/specs/schema/pending.txt: `plugin colour accepted` is owed by no property of a document", "A pending line outlives its key"},
	{owedAlone, "a case that proves a key the manifest does not have", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = "- does: 'a colour'\n  proves: ['colour accepted']\n  given: \"kind: plugin\\n\"\n  says: ['1:1: it has no `name`', '1:1: it has no `summary`']\n"
	}, "core/plugin/specs/schema/manifest.cases.yaml: the case \"a colour\" proves `colour accepted`, which the document does not owe", ""},
	{shrinking, "a pending line a case already proves", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = noKind
	}, "core/plugin/specs/schema/pending.txt: `plugin . no-kind` is pending, and the case \"no kind\" proves it: remove the line", "A proof is given and its pending line stays"},
	{shrinking, "a pending line written twice", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] += "plugin permissions effect\n"
	}, "core/plugin/specs/schema/pending.txt: `plugin permissions effect` is written twice", ""},
	{truthful, "a case that claims a proof its document does not exercise", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = strings.Replace(noKind, ". no-kind", ". other-kind", 1)
	}, "core/plugin/specs/schema/manifest.cases.yaml: the case \"no kind\" does not prove `. other-kind`: `other-kind` is proved by a document refused under that rule at ``, and this one is not", "A case claims what it does not exercise"},
	{truthful, "a case whose sentence is no longer the one read", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = strings.Replace(noKind, "opens with", "starts with", 1)
	}, "core/plugin/specs/schema/manifest.cases.yaml: the case \"no kind\" says [\"1:1: it has no `kind`: a plugin starts with `kind: plugin`\"], and its document is read with [\"1:1: it has no `kind`: a plugin opens with `kind: plugin`\"]", ""},
	{truthful, "a proof on a system claimed with no run on one", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "the case \"a tool that gives casks\" does not prove `app.installs effect`: `effect` is proved by a run on the fake systems, and no run is handed the documents of `plugin` yet", "A case claims a proof on a system no run makes"},
	{truthful, "a run on a system that stays green without the property", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "the case \"a tool that gives casks\" does not prove `app.installs effect`: its run stays green without `app.installs`: claimed, not exercised", "A run on a system stays green without its property"},
	{truthful, "a run on a system that sees a word written, never which", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "the case \"a tool that gives casks\" does not prove `app.installs effect`: its run stays green with each value at `app.installs` swapped for the next word of `apt`, `cask`, `bun`, `script`, `path`: claimed, not exercised", "A run on a system stays green with another word"},
	{shrinking, "a pending line a run on a system already proves", func(f map[string]string) {
		f["core/plugin/specs/schema/manifest.cases.yaml"] = installsCask
	}, "core/plugin/specs/schema/pending.txt: `plugin app.installs effect` is pending, and the case \"a tool that gives casks\" proves it: remove the line", ""},
	{retiredApart, "a retired key written among the live ones", func(f map[string]string) {
		f["core/plugin/plugin.go"] += "\nvar gone = schema.Retired(\"colour\", \"it is gone\")\n"
	}, "core/plugin/plugin.go: names a retired key: the keys a document no longer has are one list, in the `retired.go` beside its description", "A retired key sits among the live ones"},
	{retiredApart, "a list of retired keys that imports more than the schema", func(f map[string]string) {
		f["core/plugin/retired.go"] = "package plugin\n\nimport (\n\t_ \"os\"\n\n\t\"spwn.sh/core/kernel/schema\"\n)\n\nvar retired = []schema.Hint{}\n"
	}, "core/plugin/retired.go: imports [os spwn.sh/core/kernel/schema]: the list of retired keys imports the schema alone, and reads nothing", ""},
	{held, "a document described and held by no gate", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/schema\"\n\nvar Document = schema.Document[struct{}]{Kind: \"machinefile\"}\n"
	}, "core/machine/machinefile/contract/document.go: describes a document `Documents` does not list: its properties are on no page of what is supported, and none is proved or pending", "A document is described and held by no gate"},
	{held, "a document described under another name of the schema", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = "package contract\n\nimport described \"spwn.sh/core/kernel/schema\"\n\ntype file = described.Document[struct{}]\n\nvar Document = file{Kind: \"machinefile\"}\n"
	}, "core/machine/machinefile/contract/document.go: describes a document `Documents` does not list", ""},
	{manifests, "a setting that says it has an effect, with none in the folder", func(f map[string]string) {
		delete(f, "store/plugins/timezone/effect.go")
	}, "store/plugins/timezone/entry.yaml: a setting says `effect: true`, and the folder holds no `effect.go`", ""},
	{manifests, "an effect no setting of the manifest declares", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], ", effect: true", "", 1)
	}, "store/plugins/timezone/effect.go: an effect no setting of the manifest declares with `effect: true`", "An effect is declared by no setting"},

	{packages, "a plugin that imports the API of extensions", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/core/extension: the code of a plugin imports the plugin API (core/plugin) and the standard library", "A plugin imports the API of extensions"},
	{packages, "a plugin that imports an extension", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/extensions/storage\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/extensions/storage: the code of a plugin imports the plugin API", ""},
	{packages, "a plugin that imports the kernel", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/kernel/call\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/core/kernel/call: the code of a plugin imports the plugin API", "A plugin imports the kernel"},
	{packages, "a plugin that imports a library", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "store/plugins/timezone/effect.go: imports go.yaml.in/yaml/v3: the code of a plugin imports the plugin API", ""},
	{packages, "a plugin whose effect, not its proof, imports a kit of the plugin API", func(f map[string]string) {
		f["store/plugins/timezone/effect.go"] = "package timezone\n\nimport _ \"spwn.sh/core/plugin/specs/effecttest\"\n"
	}, "store/plugins/timezone/effect.go: imports spwn.sh/core/plugin/specs/effecttest: the code of a plugin imports the plugin API", ""},
	{packages, "the list of the store that imports a brick", func(f map[string]string) {
		f["store/store.go"] = "package store\n\nimport (\n\t_ \"spwn.sh/core/machine/setting/contract\"\n\t_ \"spwn.sh/core/plugin\"\n\t_ \"spwn.sh/store/plugins/timezone\"\n)\n"
	}, "store/store.go: imports spwn.sh/core/machine/setting/contract: the code of a plugin imports the plugin API", ""},
	{packages, "an effect the list of the store does not list", func(f map[string]string) {
		f["store/store.go"] = "package store\n"
	}, "store/plugins/timezone/effect.go: an effect no line of store/store.go lists", "An effect is listed nowhere"},
	{packages, "code of the store beside no plugin", func(f map[string]string) {
		f["store/helpers/apply.go"] = "package helpers\n"
	}, "store/helpers/apply.go: code of the store is the list, `store/store.go`, and an `effect.go` beside the document of a plugin", ""},
	{packages, "a second file of code in a plugin", func(f map[string]string) {
		f["store/plugins/timezone/apply.go"] = "package timezone\n"
	}, "store/plugins/timezone/apply.go: code of the store is the list", ""},

	{features, "an extension named after a thing a machine can have", func(f map[string]string) {
		f["store/plugins/docker/entry.yaml"] = "kind: plugin\nname: docker\n"
		f["extensions/docker/README.md"] = bordered("docker", "It is docker.")
		f["extensions/docker/extension.yaml"] = manifest("docker")
		f["extensions/docker/extension.go"] = "package docker\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n"
	}, "extensions/docker: has the name of what the plugin store/plugins/docker gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store", "An extension is named after a technology"},
	{features, "an extension named after a command a plugin provides", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "provides: [storage]\n"
	}, "extensions/storage: has the name of what the plugin store/plugins/timezone gives a machine", ""},

	{nested, "a plugin that names a kit", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "kits: [tools]\n"
	}, "store/plugins/timezone: names tools under `kits`, which an entry of plugins never does", "A plugin names what is above it"},
	{nested, "a plugin that requires a plugin the store does not hold", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "requires: [ghost]\n"
	}, "store/plugins/timezone: names ghost under `requires`, which is no entry of store/plugins", ""},

	{worded, "a document of the store that says the retired word", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], "The clock.", "The package of the clock.", 1)
	}, "store/plugins/timezone/entry.yaml: says `package`: a thing a machine can have is a plugin", "The store says the retired word"},
	{worded, "a page of the core that says the retired word", func(f map[string]string) {
		f["core/kernel/call/README.md"] += "\nThe package every contract imports.\n"
	}, "core/kernel/call/README.md: says `package`", ""},
	{worded, "a comment of an extension that says the retired word", func(f map[string]string) {
		f["extensions/storage/extension.go"] += "\n// value: the packages a machine keeps.\n"
	}, "extensions/storage/extension.go: says `package`", ""},
	{worded, "a page of the manual that says the retired word", func(f map[string]string) {
		f["docs/README.md"] += "\nEvery Package of the store.\n"
	}, "docs/README.md: says `package`", ""},
	{worded, "a file of the root that says the retired word", func(f map[string]string) {
		f["README.md"] += "\nRead `package.json`, then install the package.\n"
	}, "README.md: says `package`", ""},
	{worded, "a comment of the manifest of Cargo that says the retired word", func(f map[string]string) {
		f["app/desktop/native/Cargo.toml"] = "[package]\n# the package of the desktop\nname = \"desktop\"\n"
	}, "app/desktop/native/Cargo.toml: says `package`", "The manifest of a tool says the retired word beyond its form"},
	{worded, "a name in the lock of Cargo that says the retired word", func(f map[string]string) {
		f["app/desktop/native/Cargo.lock"] = "[[package]]\nname = \"package\"\n"
	}, "app/desktop/native/Cargo.lock: says `package`", ""},
	{worded, "the table of Cargo in a file that is not Cargo's", func(f map[string]string) {
		f["app/desktop/native/tauri.toml"] = "[package]\nname = \"desktop\"\n"
	}, "app/desktop/native/tauri.toml: says `package`", ""},
	{worded, "the manifest of Swift that says the retired word beyond its one line", func(f map[string]string) {
		f["app/desktop/native/macos/menubar/Package.swift"] = "import PackageDescription\n\nlet package = Package(\n    name: \"MenuBar\" // the package of the menu bar\n)\n"
	}, "app/desktop/native/macos/menubar/Package.swift: says `package`", ""},

	{apart, "an import of what is replaced", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"spwn.sh/__legacy__/machines\"\n"
	}, "core/kernel/call/call.go: imports spwn.sh/__legacy__/machines, which is not the skeleton", ""},
	{apart, "an import of a package outside every zone", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"spwn.sh/packages/world\"\n"
	}, "core/kernel/call/call.go: imports spwn.sh/packages/world, which is not the skeleton", ""},
	{apart, "a library the skeleton does not list", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"github.com/spf13/cobra\"\n"
	}, "core/kernel/call/call.go: imports github.com/spf13/cobra, a library the skeleton does not list for it", ""},
	{apart, "a listed library in a place that may not import it", func(f map[string]string) {
		f["core/kernel/call/call.go"] = "package call\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "core/kernel/call/call.go: imports go.yaml.in/yaml/v3, a library the skeleton does not list for it", ""},
	{apart, "a part of the command line beside the adapter that reads its messages, that imports the reader", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "app/cli/presentation/ui/table.go: imports go.yaml.in/yaml/v3, a library the skeleton does not list for it", ""},
	{apart, "a module that replaces a path", func(f map[string]string) {
		f["go.mod"] += "\nreplace spwn.sh/x => ./x\n"
	}, "go.mod: replace spwn.sh/x => ./x", ""},
	{apart, "a module that requires another library", func(f map[string]string) {
		f["go.mod"] += "\nrequire github.com/spf13/cobra v1.0.0\n"
	}, "go.mod: require github.com/spf13/cobra v1.0.0", ""},

	{silent, "a declaration that says where its code comes from", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] += "# migrated from the old tree\n"
	}, `primitives/flow/brick.yaml: says "migrated"`, ""},
	{silent, "a comment that says the old word", func(f map[string]string) {
		f["core/kernel/call/call.go"] += "// the legacy way\n"
	}, `core/kernel/call/call.go: says "legacy"`, ""},
	{silent, "a part of the measure beside its records that says the old word", func(f map[string]string) {
		f["app/desktop/specs/website/measure/__setup__/probe.ts"] = "export const shown = '2 worlds running';\n"
	}, `app/desktop/specs/website/measure/__setup__/probe.ts: says "worlds"`, ""},
	{silent, "a README of the root that points to what is replaced", func(f map[string]string) {
		f["README.md"] += "\nThe old code is in `__legacy__/`.\n"
	}, "README.md: names __legacy__: nothing outside the folder of what is replaced imports it or points to it", "A page points back to what is replaced"},
	{silent, "a page of the manual that points to what is replaced", func(f map[string]string) {
		f["docs/README.md"] += "\nSee __legacy__/MIGRATION.md.\n"
	}, "docs/README.md: names __legacy__", ""},
	{silent, "a brick that reads a file of what is replaced", func(f map[string]string) {
		f["primitives/board/composition.go"] += "\nconst old = \"../../__legacy__/catalog\"\n"
	}, "primitives/board/composition.go: names __legacy__", ""},

	{owners, "a path that does not exist", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/tunnels` | `deleted` | gone |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/tunnels does not exist", ""},
	{owners, "a path with two owners", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports` | `deleted` | gone |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports is listed twice", ""},
	{owners, "a path that is the skeleton", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `primitives/board/contract` | `deleted` | gone |\n"
	}, "__legacy__/MIGRATION.md: primitives/board/contract is not a path outside the skeleton", ""},
	{owners, "a path that leaves the repository", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `../elsewhere` | `deleted` | gone |\n"
	}, "__legacy__/MIGRATION.md: ../elsewhere is not a path outside the skeleton", ""},
	{owners, "a destination that is no brick", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `core/machine/tunnels` | |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports/x.go goes to core/machine/tunnels, which is no brick", ""},
	{owners, "a path deleted with no reason", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `deleted` | |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports/x.go is deleted, and the row does not say why", ""},
	{owners, "a path that goes to a face of the program", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `app/menubar` | |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports/x.go goes to app/menubar, which is no brick", ""},

	{placed, "an old unit with no row", func(f map[string]string) {
		f["__legacy__/packages/world/x.go"] = "package world\n"
	}, "__legacy__/MIGRATION.md: __legacy__/packages has no row", "An old unit has no home"},
	{placed, "an old folder with a row for one half of it", func(f map[string]string) {
		f["__legacy__/apps/gate/main.go"] = "package main\n"
	}, "__legacy__/MIGRATION.md: __legacy__/apps/gate has no row", ""},

	{commanded, "a command that also asks a call of another noun", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, also: [board.post]}", 1)
	}, "app/cli/commands.yaml: `machines list` also asks board.post, a call of another noun", "A command reaches into another noun"},
	{commanded, "a command that asks a call of another noun and does not say why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, asks: {board.post: ''}}", 1)
	}, "app/cli/commands.yaml: `machines list` asks board.post, a call of another noun, and does not say why", ""},
	{shadowed, "an extension named as a noun the Agent space gave up", func(f map[string]string) {
		f["extensions/rooms/README.md"] = bordered("rooms", "It is here.")
		f["extensions/rooms/extension.yaml"] = manifest("rooms")
	}, "extensions/rooms/extension.yaml: is named `rooms`, a word the command line no longer says", "An extension takes a word the command line gave up"},
	{shadowed, "an extension named as the help", func(f map[string]string) {
		f["extensions/help/README.md"] = bordered("help", "It is help.")
		f["extensions/help/extension.yaml"] = manifest("help")
	}, "extensions/help/extension.yaml: is named `help`, a word the command line no longer says", ""},
	{machinery, "an extension whose call acts on a thing the program does not list", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", on: machine", ", on: agent", 1)
	}, "extensions/accounts/extension.yaml: says accounts.list acts on `agent`, and nothing declares the call agents.list", "An extension acts on a thing nothing lists"},
	{machinery, "an extension whose call for every machine no paired Mac reaches", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, fans: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list answers for every machine, and is not a call for a machine marked `far`", ""},
	{machinery, "an extension whose watch changes something", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, watches: true, plans: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list answers again at each change and is marked `plans`", ""},

	{shaped, "a call that does not say what it takes", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "    inputs: {machines.list: []}\n", "", 1)
	}, "core/machine/machine/brick.yaml: declares machines.list and not what it takes", "A call does not say what it takes"},
	{shaped, "the inputs of a call the brick does not declare", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: [], machines.fly: []}", 1)
	}, "core/machine/machine/brick.yaml: says what machines.fly takes, and does not declare it", ""},
	{shaped, "an input that does not say where it is written", taking("{name: name, of: machines}"),
		"core/machine/machine/brick.yaml: machines.list does not say where `name` is written", ""},
	{shaped, "an option a mark offers, declared as an input", taking("{name: plan, as: switch}"),
		"core/machine/machine/brick.yaml: machines.list declares `--plan`, which a mark of the call offers or every command takes", "A call declares an option that is machinery"},
	{shaped, "an input that does not say what it holds", taking("{name: name, as: argument}"),
		"core/machine/machine/brick.yaml: machines.list does not say what `name` holds", "An input holds nothing a field can be drawn from"},
	{shaped, "an input of a kind nothing knows", taking("{name: size, as: option, takes: bytes}"),
		"core/machine/machine/brick.yaml: machines.list says `size` takes \"bytes\"", ""},
	{shaped, "a name of a noun the program does not list", taking("{name: agent, as: argument, of: agents}"),
		"core/machine/machine/brick.yaml: machines.list says `agent` is a name of `agents`, and nothing declares the call agents.list", "An input names a thing nothing lists"},
	{shaped, "a switch that holds a value", taking("{name: all, as: switch, takes: text}"),
		"core/machine/machine/brick.yaml: machines.list says the switch `all` holds a value", ""},
	{shaped, "a required argument after one that is not", taking("{name: first, as: argument, takes: text}, {name: second, as: argument, takes: text, required: true}"),
		"core/machine/machine/brick.yaml: machines.list requires the argument `second` after one it does not require", ""},
	{shaped, "an argument after one given many times", taking("{name: first, as: argument, takes: text, many: true}, {name: second, as: argument, takes: text}"),
		"core/machine/machine/brick.yaml: machines.list places the argument `second` after one given many times", ""},
	{shaped, "an input declared twice", taking("{name: all, as: switch}, {name: all, as: switch}"),
		"core/machine/machine/brick.yaml: machines.list takes `all` twice", ""},
	{shaped, "an input owed by a call that is not written", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    calls: [images.list]\n    inputs: {images.list: [{name: all, as: switch, owed: true}]}\n")
	}, "core/machine/image/brick.yaml: images.list owes the input `all`, and the call itself is not written", ""},
	{shaped, "a command that is a call and says what it takes", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, inputs: [{name: all, as: switch}]}", 1)
	}, "app/cli/commands.yaml: `machines list` says what it takes, and it is a call", ""},
	{shaped, "an extension whose input holds nothing", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, inputs: [{name: provider, as: argument}]", 1)
	}, "extensions/accounts/extension.yaml: accounts.list does not say what `provider` holds", ""},

	{storied, "a command told by a status alone", func(f map[string]string) {
		f["app/cli/specs/stories/open/opens.spec.yaml"] = "description: 'It opens.'\nruns:\n    - command: 'open'\n      exit: 0\n"
	}, "app/cli/specs/stories/open/opens.spec.yaml: is no story", "A command is told by a status alone"},
	{storied, "a failure told by its sentence and not by its repair", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          the machine is gone\n"
	}, "app/cli/specs/stories/pending.txt: `failure machines.gone` has no story and no line here", "A failure is told without its repair"},
	{shaped, "what a call acts on that is no name of a noun", taking("{name: name, as: argument, takes: text, subject: true}"),
		"core/machine/machine/brick.yaml: machines.list says `name` is what it acts on, and it is no name of a noun", "A typed action has no target"},
	{shaped, "a call that acts on two things", taking("{name: first, as: argument, of: machines, required: true, subject: true}, {name: second, as: option, of: machines, subject: true}"),
		"core/machine/machine/brick.yaml: machines.list says it acts on `first` and on `second`", ""},
	{shaped, "a call that asks a name typed and does not say which", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: [{name: name, as: argument, of: machines, required: true}]}\n    names: [machines.list]", 1)
	}, "core/machine/machine/brick.yaml: machines.list asks a name typed before it runs, and does not say which input it is", "A confirmation does not know which name is typed"},
	{shaped, "a value of JSON that names no shape", taking("{name: input, as: option, takes: json}"),
		"core/machine/machine/brick.yaml: machines.list says `input` takes json and does not name its shape", ""},
	{shaped, "a secret taken as a word of the command", taking("{name: token, as: argument, takes: secret}"),
		"core/machine/machine/brick.yaml: machines.list takes the secret `token` as a word of the command", ""},
	{shaped, "a default given to what is required", taking("{name: lines, as: option, takes: number, required: true, default: '10'}"),
		"core/machine/machine/brick.yaml: machines.list gives a default to `lines`", ""},
	{shaped, "a default that is none of the words", taking("{name: state, as: option, among: [on, off], default: maybe}"),
		"core/machine/machine/brick.yaml: machines.list gives `state` the default \"maybe\"", ""},
	{shaped, "an option never given with one the call does not take", taking("{name: all, as: switch, without: [none]}"),
		"core/machine/machine/brick.yaml: machines.list says `all` is never given with `none`", ""},
	{shaped, "a call that refuses with a failure nothing declares", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "refuses: {machines.list: []}", "refuses: {machines.list: [machines.lost]}", 1)
	}, "core/machine/machine/brick.yaml: says machines.list refuses with machines.lost, which is no failure a unit declares", "A call refuses with a failure nothing declares"},

	{refusing, "a call of a brick that does not say what it refuses with", func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "    refuses: {machines.list: []}\n", "", 1)
	}, "core/machine/machine/brick.yaml: declares machines.list and not what it refuses with", "A call does not say what it refuses with"},
	{refusing, "a command of an extension that does not say what it refuses with", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", refuses: []", "", 1)
	}, "extensions/accounts/extension.yaml: says how accounts.list is commanded and not what it refuses with", ""},
	{refusing, "a call that refuses with a code its `refuses` does not say", func(f map[string]string) {
		f["core/machine/machine/contract/list.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/call\"\n\n" +
			"var Lost = call.Mode{Code: \"machines.lost\", Type: call.Failed, When: \"the machine is lost\", Repair: \"find it\"}\n\n" +
			"var List = call.Declaration[None, Fleet]{\n\tName:   \"machines.list\",\n\tErrors: []call.Mode{Lost},\n}\n"
	}, "core/machine/machine/brick.yaml: machines.list refuses with machines.lost, which its declaration in Go names and `refuses` does not", "A call refuses with a code it does not declare"},

	{questioned, "a call that asks and says no question", asking(""),
		"core/machine/machine/brick.yaml: machines.list asks before it runs and does not say its question", "A call asks and says no question"},
	{questioned, "a question that does not say what is lost", asking("    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.'}}\n"),
		"core/machine/machine/brick.yaml: machines.list asks before it runs and its question does not say what it `loses`", "A question does not say what is lost"},
	{questioned, "a question with no detail", asking("    questions: {machines.list: {title: 'Stop it?', loses: 'Nothing.'}}\n"),
		"core/machine/machine/brick.yaml: machines.list asks before it runs and its question has no `detail`", ""},
	{questioned, "a question whose title asks nothing", asking("    questions: {machines.list: {title: 'Stop it.', detail: 'It stops.', loses: 'Nothing.'}}\n"),
		"core/machine/machine/brick.yaml: machines.list asks before it runs, and the title of its question is no question", ""},
	{questioned, "a question said by a call that asks nothing", func(f map[string]string) {
		f[machineBrick] += "    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.', loses: 'Nothing.'}}\n"
	}, "core/machine/machine/brick.yaml: machines.list says a question and asks nothing", ""},
	{questioned, "the question of a call the brick does not declare", func(f map[string]string) {
		f[machineBrick] += "    questions: {machines.fly: {title: 'Fly?', detail: 'It flies.', loses: 'Nothing.'}}\n"
	}, "core/machine/machine/brick.yaml: says the question of machines.fly, and does not declare it", ""},
	{questioned, "an extension whose call asks and says no question", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, plans: true, confirms: true", 1)
	}, "extensions/accounts/extension.yaml: accounts.list asks before it runs and does not say its question", ""},
	{questioned, "an extension whose call says a question and asks nothing", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, question: {title: 'Stop it?', detail: 'It stops.', loses: 'Nothing.'}", 1)
	}, "extensions/accounts/extension.yaml: accounts.list says a question and asks nothing", ""},
	{toned, "a presenter that gives a row a tone nothing declares", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nvar row = Row{Tone: \"loud\"}\n"
	}, "app/cli/presentation/presenter/machines.go: gives a row the tone \"loud\"", ""},
	{recorded, "a record an extension keeps as a history", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "histories: [seen]\n"
		f[machineBrick] += "    records: [accounts.seen]\n"
	}, "core/machine/machine/brick.yaml: keeps the record accounts.seen, which extensions/accounts, as a history, keeps already", ""},
	{beside, "a brick that asks the system where the home is", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar home, _ = os.UserHomeDir()\n"
	}, "core/machine/machine/composition.go: says os.UserHomeDir", "A brick finds its own folder"},
	{beside, "a brick that names a folder of the library of a Mac", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst logs = \"Library/Logs/spwn\"\n"
	}, "core/machine/machine/composition.go: names the folder Library/Logs/spwn", ""},
	{beside, "a brick that joins a root by hand", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar state = filepath.Join(home, \".local\", \"state\")\n"
	}, "core/machine/machine/composition.go: says Join(home, \".local\"", ""},
	{silent, "a page that says a noun the Agent space gave up, in the singular", func(f map[string]string) {
		f["core/agent/README.md"] += "\nAn agent works in a room.\n"
	}, `core/agent/README.md: says "room", a noun the Agent space gave up`, ""},
	{storied, "a failure told by its code and not by its sentence", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          machines.gone\n"
	}, "app/cli/specs/stories/pending.txt: `failure machines.gone` has no story and no line here", "A failure is told by its code"},
	{storied, "a run read by a person that prints a code", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          machines.gone: the machine is gone\n"
	}, "app/cli/specs/stories/machines/gone.spec.yaml: `machines list` prints the code machines.gone and takes no `--json`", "A person is shown a code"},
	{storied, "a finding with no story and no pending line", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar expired = extension.Finding{Says: \"the sign-in to \" + name + \" has expired\", Repair: \"sign in\"}\n"
	}, "extensions/accounts/specs/stories/pending.txt: `finding the sign-in to … has expired` has no story and no line here", "A finding has no story"},
	{storied, "an option a call takes, with no story and no pending line", taking("{name: all, as: switch}"),
		"app/cli/specs/stories/pending.txt: `option machines list --all` has no story and no line here", ""},

	{readable, "a function that builds a failure", func(f map[string]string) {
		f[goneFile] = "package contract\n\nfunc gone(name string) failure.Mode {\n\treturn failure.Mode{Code: \"machines.gone\", Type: failure.Refused, When: \"the machine is gone\", Repair: \"list them\"}\n}\n"
	}, "core/machine/machine/contract/errors.go: gone answers a failure", "A failure is built by a function"},
	{readable, "a failure written by position", func(f map[string]string) {
		f[goneFile] = "package contract\n\nvar Gone = failure.Mode{\"machines.gone\", failure.Refused, \"the machine is gone\", \"list them\"}\n"
	}, "core/machine/machine/contract/errors.go: declares a failure by position", ""},
	{readable, "a failure whose sentence is computed", func(f map[string]string) {
		f[goneFile] = strings.Replace(gone, "\"the machine is gone\"", "\"the machine \" + name + \" is gone\"", 1)
	}, "core/machine/machine/contract/errors.go: the failure machines.gone does not hold its sentence", "A failure hides its sentence"},
	{readable, "a failure that does not say its type", func(f map[string]string) {
		f[goneFile] = strings.Replace(gone, "\tType:   failure.Refused,\n", "", 1)
	}, "core/machine/machine/contract/errors.go: the failure machines.gone does not say its type", ""},
	{readable, "a failure declared twice", func(f map[string]string) {
		f[goneFile] = gone
		f["core/machine/setting/contract/errors.go"] = gone
	}, "core/machine/setting/contract/errors.go: declares the failure machines.gone, which core/machine/machine/contract/errors.go declares already", ""},
	{readable, "a finding whose sentence is formed elsewhere", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar expired = extension.Finding{Says: says, Repair: \"sign in\"}\n"
	}, "extensions/accounts/internal/application/signins.go: forms the sentence of a finding elsewhere", "A finding hides its sentence"},

	{toned, "a command line with no tone", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "tones:\n    - {name: quiet, means: 'It matters less.'}\n", "", 1)
	}, "app/cli/messages.yaml: declares no tone", ""},
	{toned, "a tone that does not say what it means", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "means: 'It matters less.'", "means: ''", 1)
	}, "app/cli/messages.yaml: the tone quiet does not say what it means", ""},
	{toned, "a presenter that writes an escape of the terminal", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nconst red = \"\\x1b[31m\"\n"
	}, "app/cli/presentation/presenter/machines.go: writes an escape of the terminal", "A presenter picks a colour"},
	{toned, "the connector that writes an escape of the terminal", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/engine/socket.go"] = "package engine\n\nconst bold = \"\\033[1m\"\n"
	}, "app/cli/infrastructure/outbound/engine/socket.go: writes an escape of the terminal", ""},

	{beside, "a product that names no leaf", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "leaf: spwn-next\n", "", 1)
	}, "product.yaml: names no leaf", ""},
	{beside, "a leaf that is the name of the program", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "leaf: spwn-next\n", "leaf: spwn\n", 1)
	}, "product.yaml: the leaf is `spwn`, the name of the program", "The program shares its folder with the release it replaces"},
	{beside, "a brick that names another folder of the roots", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst socket = \"~/.local/state/spwn/engine.sock\"\n"
	}, "core/machine/machine/composition.go: names the folder .local/state/spwn", "A brick writes outside the leaf"},
	{beside, "a second place that writes the leaf", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst leaf = \"spwn-next\"\n"
	}, "core/machine/machine/composition.go: writes the leaf `spwn-next`", ""},

	{recorded, "a record two bricks keep", func(f map[string]string) {
		f[machineBrick] += "    records: [machine.machines]\n"
		f["core/machine/setting/brick.yaml"] += "publishes:\n    records: [machine.machines]\n"
	}, "core/machine/setting/brick.yaml: keeps the record machine.machines, which core/machine/machine keeps already", "A record has two owners"},
	{recorded, "a primitive that keeps a record", func(f map[string]string) {
		f["primitives/board/brick.yaml"] += "    records: [board.threads]\n"
	}, "primitives/board/brick.yaml: keeps the record board.threads: a record is kept by a brick of the engine or of a space", ""},
	{recorded, "a record with no store in its name", func(f map[string]string) {
		f[machineBrick] += "    records: [machines]\n"
	}, "core/machine/machine/brick.yaml: keeps the record \"machines\", which is not named `<noun>.<store>`", ""},

	{silent, "a page that types a command the command line gave up", func(f map[string]string) {
		f["core/agent/README.md"] += "\nRun `spwn help` to read them.\n"
	}, "core/agent/README.md: says `spwn help`, a command the command line gave up", ""},
	{silent, "a page that says the old name of the program, in the plural", func(f map[string]string) {
		f["core/agent/README.md"] += "\nTwo stations ran.\n"
	}, `core/agent/README.md: says "stations", and the skeleton never points back`, ""},

	{unshared, "an engine that binds the released engine's socket", func(f map[string]string) {
		f["app/engine/place.go"] = "package engine\n\nconst socket = \"station/engine.sock\"\n"
	}, `app/engine/place.go: names "station/", which the released engine owns: the engine of this tree shares nothing with it`, "The new engine takes the released engine's socket"},
	{unshared, "an engine that opens the released engine's folder of state", func(f map[string]string) {
		f["app/engine/place.go"] = "package engine\n\nimport (\n\t\"os\"\n\t\"path/filepath\"\n)\n\nvar state = filepath.Join(os.Getenv(\"HOME\"), \".local\", \"state\", \"station\")\n"
	}, `app/engine/place.go: names "\"station\"", which the released engine owns`, ""},
	{unshared, "a page that writes the released engine's folder of state as a path", func(f map[string]string) {
		f["core/agent/README.md"] += "\nIts socket is `~/.local/state/station/engine.sock`.\n"
	}, `core/agent/README.md: names "station/", which the released engine owns`, ""},
	{unshared, "a variable of the released engine", func(f map[string]string) {
		f["app/engine/place.go"] = "package engine\n\nconst override = \"STATION_ENGINE_SOCKET\"\n"
	}, `app/engine/place.go: names "STATION_", which the released engine owns`, ""},
	{unshared, "the released engine's bundle", func(f map[string]string) {
		f["app/desktop/native/tauri.conf.json"] = "{\"identifier\": \"com.jterrazz.station.menubar\"}\n"
	}, `app/desktop/native/tauri.conf.json: names "com.jterrazz.station", which the released engine owns`, ""},
	{unshared, "a launch label under the released Spwn's bundle, beside this tree's own id", func(f map[string]string) {
		f["app/desktop/native/tauri.conf.json"] = "{\"identifier\": \"com.jterrazz.spwn.next\", \"label\": \"com.jterrazz.spwn.engine\"}\n"
	}, `app/desktop/native/tauri.conf.json: names "com.jterrazz.spwn.engine", which the released engine owns`, ""},
	{unshared, "the hypervisor's home of the released engine", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/tart/home.go"] = "package tart\n\nconst home = \"TART_HOME\"\n"
	}, `core/machine/machine/internal/infrastructure/tart/home.go: names "TART_HOME", which the released engine owns`, ""},
	{unshared, "the hypervisor's folder in a home", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/tart/home.go"] = "package tart\n\nconst home = \"~/.tart\"\n"
	}, `core/machine/machine/internal/infrastructure/tart/home.go: names ".tart", which the released engine owns`, ""},

	{paged, "a manifest that still says a tab", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "tabs:\n    - {id: old, title: Old, display: old, call: accounts.list}\n"
	}, "extensions/accounts/extension.yaml: says `tabs` or `glances`", "A unit still says a tab"},
	{paged, "a brick that still says a glance", func(f map[string]string) {
		f[machineBrick] += "    glances: [busy]\n"
	}, "core/machine/machine/brick.yaml: says `tabs` or `glances`", ""},
	{paged, "a page that is blocks and code together", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "code: signins}", "code: signins, blocks: true}", 1)
	}, "the page sign-ins is blocks and code together", "A page has two authors"},
	{paged, "a page that is neither blocks nor code", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], ", code: signins}", "}", 1)
	}, "the page sign-ins is neither blocks nor code", ""},
	{paged, "a coded page with no file", func(f map[string]string) {
		delete(f, "extensions/accounts/display/signins.ts")
	}, "the page sign-ins is drawn by the code signins, and display/signins.ts is not there", "A coded page has no code"},
	{paged, "a page laid out in a pattern nothing knows", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "pattern: table", "pattern: wall", 1)
	}, `the page sign-ins is laid out in "wall"`, ""},
	{paged, "a page answered by a call the extension does not give", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "call: accounts.list, code", "call: accounts.free, code", 1)
	}, `the page sign-ins is answered by "accounts.free"`, ""},
	{paged, "a body no page names", func(f map[string]string) {
		f["extensions/accounts/display/other.ts"] = "export const other = 1;\n"
	}, "extensions/accounts/display/other.ts: a body no page of its unit names", ""},
	{paged, "TypeScript of an extension outside its coded pages", func(f map[string]string) {
		f["extensions/accounts/internal/draw.ts"] = "export const drawn = 1;\n"
	}, "extensions/accounts/internal/draw.ts: the TypeScript of an extension lives in `display/` alone", "An extension holds TypeScript beside its pages"},
	{paged, "a presenter beside no page of blocks", func(f map[string]string) {
		f["extensions/accounts/page/signins.go"] = "package page\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "extensions/accounts/page/signins.go: a presenter, and no page of its extension is blocks", ""},
	{paged, "a presenter that imports what asks", func(f map[string]string) {
		blocks(f)
		f["extensions/accounts/page/signins.go"] = "package page\n\nimport _ \"spwn.sh/extensions/accounts/internal/application\"\n"
	}, "extensions/accounts/page/signins.go: imports extensions/accounts/internal/application: a presenter is handed an answer", "A presenter asks"},

	{twinned, "the package that says another number", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = "export const api = 1;\n"
	}, "core/extension/package/src/index.ts: says the API is 1, and core/extension/api.txt says 0", "The API has two numbers"},
	{twinned, "the package that says no number", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = "export const other = 0;\n"
	}, "core/extension/package/src/index.ts: does not say `export const api = 0;`", ""},
	{twinned, "the package that exports from another folder", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "export * from '../more';\n"
	}, "core/extension/package/src/index.ts: exports from another folder", ""},

	{enveloped, "a command line that declares no envelope", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, soundSlots, "", 1)
	}, "app/cli/messages.yaml: the envelope of `--json` holds the keys []", "`--json` has no envelope"},
	{enveloped, "an envelope with a third key", func(f map[string]string) {
		f["app/cli/messages.yaml"] = soundMessages + "    - {key: drawing, holds: 'The rows.'}\n"
	}, "app/cli/messages.yaml: the envelope of `--json` holds the keys [data citation drawing]", ""},
	{enveloped, "data that may be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'The document.'}", "holds: 'The document.', empty: true}", 1)
	}, "app/cli/messages.yaml: the key `data` of the envelope says it may be empty: true", ""},
	{enveloped, "a citation that may not be empty", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, ", empty: true}", "}", 1)
	}, "app/cli/messages.yaml: the key `citation` of the envelope says it may be empty: false", ""},
	{enveloped, "a key that does not say what it holds", func(f map[string]string) {
		f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "holds: 'Where it is read.'", "holds: ''", 1)
	}, "app/cli/messages.yaml: the key `citation` of the envelope does not say what it holds", ""},
	{enveloped, "what answers `--json` and writes no citation", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tCitation *int `json:\"citation\"`\n", "", 1)
	}, "app/cli/infrastructure/outbound/data: writes no key `citation`", "The wire has no place for a citation"},

	{enveloped, "an answer written outside the envelope", func(f map[string]string) {
		f[envelopeFile] = soundEnvelope + "\nfunc answer() { writeJSON(j.Out, document) }\n"
	}, "app/cli/infrastructure/outbound/data: writes `document` as JSON outside the envelope", "`--json` has a path outside the envelope"},
	{enveloped, "an envelope that writes a third key", func(f map[string]string) {
		f[envelopeFile] = strings.Replace(soundEnvelope, "\tCitation *int `json:\"citation\"`\n", "\tCitation *int `json:\"citation\"`\n\tDrawing  any  `json:\"drawing\"`\n", 1)
	}, "app/cli/infrastructure/outbound/data: its envelope writes the keys [data citation drawing]", ""},
	{enveloped, "a second place that encodes an answer", func(f map[string]string) {
		f[envelopeFile] = soundEnvelope + "\nfunc one() { json.NewEncoder(w) }\n\nfunc two() { json.NewEncoder(w) }\n"
	}, "app/cli/infrastructure/outbound/data: encodes JSON in 2 places", ""},
	{enveloped, "a second envelope, in the kernel", func(f map[string]string) {
		f["core/kernel/command/run.go"] = "package command\n\ntype envelope struct {\n\tData     any `json:\"data\"`\n\tCitation any `json:\"citation\"`\n}\n"
	}, "core/kernel/command/run.go: declares an envelope of `--json`", "A second envelope answers `--json`"},

	{blocked, "a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = "package page\n\nfunc (Notice) block() string { return \"notice\" }\nfunc (Wall) block() string   { return \"wall\" }\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: reads no block `wall`, which core/kernel/page writes", "The desktop draws a block the kernel does not know"},
	{blocked, "a block the package reads and the kernel does not write", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly kind: 'wall' };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: reads the block `wall`, which core/kernel/page does not write", ""},
	{blocked, "a face that declares a block of its own", func(f map[string]string) {
		f["app/desktop/src/application/page/block.ts"] = "export type Block =\n    | { readonly kind: 'cards' };\n"
	}, "app/desktop/src/application/page/block.ts: declares a `Block` of its own", ""},
	{blocked, "a face that declares a tree of its own", func(f map[string]string) {
		f["app/desktop/src/application/gateway/engine.ts"] = "export type Navigation = {\n    readonly machine: readonly string[];\n};\n"
	}, "app/desktop/src/application/gateway/engine.ts: declares a `Navigation` of its own", "The desktop declares a tree of its own"},
	{blocked, "a face that declares a read of a page of its own", func(f map[string]string) {
		f["app/desktop/src/application/gateway/engine.ts"] = "export type PageRead =\n    | { readonly state: 'absent' };\n"
	}, "app/desktop/src/application/gateway/engine.ts: declares a `PageRead` of its own", ""},

	{treed, "a key of an entry the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Entry struct {\n\tLabel string `json:\"label\"`\n\tPage  string `json:\"page\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationEntry = {\n    readonly label: string;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationEntry` reads the keys [label], and `Entry` of core/kernel/page writes [label page]", "The desktop reads a tree the kernel does not write"},
	{treed, "a place the package reads and the kernel does not write", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationPlace = {\n    readonly entry: string;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationPlace` reads the keys [entry], and `Place` of core/kernel/page writes []", ""},
	{treed, "a way back the kernel may leave out and the package always reads", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Back struct {\n\tLabel string `json:\"label\"`\n\tPage  string `json:\"page,omitempty\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationBack = {\n    readonly label: string;\n    readonly page: string;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationBack` reads `page` as required string, and `Back` of core/kernel/page writes it as optional string", "The desktop reads a key the kernel may leave out"},
	{treed, "a count of what waits the package reads as a text", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Waiting struct {\n\tInbox    int `json:\"inbox\"`\n\tSettings int `json:\"settings\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationWaiting = {\n    readonly inbox: string;\n    readonly settings: number;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationWaiting` reads `inbox` as required string, and `Waiting` of core/kernel/page writes it as required number", "The desktop reads a key as another type"},
	{treed, "an inbox whose waits the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Inbox struct {\n\tNeeds []Entry `json:\"needs\"`\n\tWaits []Entry `json:\"waits\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationInbox = {\n    readonly needs: readonly string[];\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationInbox` reads the keys [needs], and `Inbox` of core/kernel/page writes [needs waits]", ""},
	{treed, "a navigation that reads a key beside the three spaces the kernel does not write", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Navigation struct {\n\tAgent   []Group `json:\"agent\"`\n\tMachine []Group `json:\"machine\"`\n\tOS      []Group `json:\"os\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Navigation = Readonly<Record<Space, readonly string[]>> & {\n    readonly inbox?: number;\n};\n"
	}, "core/extension/package/src/index.ts: `Navigation` reads the keys [agent inbox machine os], and `Navigation` of core/kernel/page writes [agent machine os]", ""},
	{treed, "a listed page whose reading the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Listed struct {\n\tPage    string `json:\"page\"`\n\tReading *Line  `json:\"reading,omitempty\"`\n\tTitle   string `json:\"title\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type ListedPage = {\n    readonly page: string;\n    readonly title: string;\n};\n"
	}, "core/extension/package/src/index.ts: `ListedPage` reads the keys [page title], and `Listed` of core/kernel/page writes [page reading title]", "The desktop lists a page without what it reads"},
	{treed, "a reading whose state the package always reads", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Line struct {\n\tSays  string `json:\"says\"`\n\tState *Stamp `json:\"state,omitempty\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type PageLine = {\n    readonly says: string;\n    readonly state: Stamp;\n};\n"
	}, "core/extension/package/src/index.ts: `PageLine` reads `state` as required Stamp, and `Line` of core/kernel/page writes it as optional Stamp", ""},

	{twinShapes, "a key of a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly detail: string; readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: the block `notice` reads the keys [detail], and `Notice` of core/kernel/page writes [action detail]", "The desktop leaves out a key of a block"},
	{twinShapes, "a key of a block the kernel always writes and the package reads as optional", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | {\n          readonly action?: Action;\n          readonly detail?: string;\n          readonly kind: 'notice';\n      };\n\nexport type Other = 1;\n"
	}, "core/extension/package/src/index.ts: the block `notice` reads `detail` as optional, and `Notice` of core/kernel/page writes it as required", ""},
	{twinShapes, "a key of a page of a machine the contract writes and the package does not read", func(f map[string]string) {
		f["core/machine/machine/contract/list.go"] = "package contract\n\ntype Page struct {\n\tIcon string `json:\"icon\"`\n\tID   string `json:\"id\"`\n}\n"
	}, "core/extension/package/src/index.ts: `Page` reads the keys [id], and `Page` of core/machine/machine/contract writes [icon id]", "The desktop lists a page without its icon"},
	{twinShapes, "a key of a page of an extension the contract writes and the package does not read", func(f map[string]string) {
		f["core/engine/engine/contract/extensions.go"] = "package contract\n\ntype Page struct {\n\tID    string `json:\"id\"`\n\tOrder int    `json:\"order\"`\n}\n"
	}, "core/extension/package/src/index.ts: `Page` reads the keys [id], and `Page` of core/engine/engine/contract writes [id order]", "The desktop lists an outlined page without its place"},
	{twinShapes, "a block the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/page.go"] = soundNotice
	}, "core/extension/package/src/index.ts: reads no block `notice`, which core/kernel/page writes", ""},
	{twinShapes, "a block whose keys no struct of its own says", func(f map[string]string) {
		f["core/kernel/page/page.go"] = "package page\n\nfunc (Notice) block() string { return \"notice\" }\n\ntype Notice = struct{ Detail string }\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Block =\n    | { readonly detail: string; readonly kind: 'notice' };\n\nexport type Other = 1;\n"
	}, "core/kernel/page: writes the block `notice` as `Notice`, whose keys no struct of its own says", ""},
	{twinShapes, "a page the package does not read", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = strings.Replace(f["core/extension/package/src/index.ts"], "\nexport type Page = {\n    readonly id: string;\n};\n", "", 1)
	}, "core/extension/package/src/index.ts: reads no `Page`, which [core/machine/machine/contract core/engine/engine/contract] write", ""},
	{twinShapes, "a page the package reads and a contract does not write", func(f map[string]string) {
		delete(f, "core/engine/engine/contract/extensions.go")
	}, "core/engine/engine/contract: writes no `Page`, which core/extension/package/src/index.ts reads", ""},

	{iconed, "an icon the kernel draws and the package does not read", func(f map[string]string) {
		f["core/kernel/page/icon.go"] = strings.Replace(soundIcons, "\tLayersIcon Icon = \"layers\"\n", "\tLayersIcon Icon = \"layers\"\n\tPlugIcon   Icon = \"plug\"\n", 1)
	}, "core/extension/package/src/index.ts: reads no icon `plug`, which core/kernel/page draws", "The desktop is offered an icon it cannot name"},
	{iconed, "an icon the package reads and the kernel does not draw", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] = strings.Replace(f["core/extension/package/src/index.ts"], "'layers';", "'layers' | 'sun';", 1)
	}, "core/extension/package/src/index.ts: reads the icon `sun`, which core/kernel/page does not draw", ""},
	{iconed, "a page that says an icon no face draws", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "icon: key", "icon: rocket", 1)
	}, `extensions/accounts/extension.yaml: the page sign-ins says the icon "rocket", which is none of [key layers]`, "A page says an icon no face draws"},
	{iconed, "a page that says no icon", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], " icon: key,", "", 1)
	}, `extensions/accounts/extension.yaml: the page sign-ins says the icon "", which is none of [key layers]`, ""},
	{iconed, "an outline whose page says an icon no face draws", func(f map[string]string) {
		f["extensions/awake/extension.yaml"] = strings.Replace(f["extensions/awake/extension.yaml"], "icon: layers", "icon: moon", 1)
	}, `extensions/awake/extension.yaml: the page awake says the icon "moon", which is none of [key layers]`, ""},
	{iconed, "an outline whose page says no title", func(f map[string]string) {
		f["extensions/awake/extension.yaml"] = strings.Replace(f["extensions/awake/extension.yaml"], "title: Awake, ", "", 1)
	}, "extensions/awake/extension.yaml: the page awake says no title", ""},
	{iconed, "a page that says no place in the tree", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], " order: 1,", "", 1)
	}, "extensions/accounts/extension.yaml: the page sign-ins says no order", ""},
	{iconed, "two pages of one space at one place", func(f map[string]string) {
		f["extensions/awake/extension.yaml"] = strings.Replace(f["extensions/awake/extension.yaml"], "order: 2", "order: 1", 1)
	}, "extensions/awake/extension.yaml: the page awake is placed at 1, as the page sign-ins of extensions/accounts/extension.yaml: two pages of the space machine never tie", "Two extensions tie in the tree"},

	{shaped, "a text held to no grammar", taking("{name: label, as: option, takes: text}"),
		"core/machine/machine/brick.yaml: machines.list says `label` takes text and not what the text is held to", "A text is free"},
	{shaped, "a grammar nothing knows", taking("{name: label, as: option, takes: text, grammar: poem}"),
		"core/machine/machine/brick.yaml: machines.list holds `label` to the grammar \"poem\"", ""},
	{shaped, "a grammar given to what is no text", taking("{name: lines, as: option, takes: number, grammar: name}"),
		"core/machine/machine/brick.yaml: machines.list gives `lines` a grammar, and it takes no text", ""},
	{shaped, "a name said free", taking("{name: name, as: argument, takes: text, grammar: free}"),
		"core/machine/machine/brick.yaml: machines.list holds `name` to the grammar free: an input of that name is held to `name`", ""},
}

// value: the sound tree where the one page of the extension is blocks: a presenter in Go, and no TypeScript.
func blocks(f map[string]string) {
	f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "code: signins}", "blocks: true}", 1)
	delete(f, "extensions/accounts/display/signins.ts")
	delete(f, "extensions/accounts/display/contract.ts")
	delete(f, "app/desktop/src/pages.generated.ts")
	f["app/desktop/src/window.ts"] = "import type { Ask } from '@spwn/extension';\n"
	f["extensions/accounts/page/signins.go"] = "package page\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts/contract\"\n)\n"
}

const machineBrick = "core/machine/machine/brick.yaml"

// value: the sound tree where the one call of the machine brick takes the inputs given.
func taking(inputs string) func(map[string]string) {
	return func(f map[string]string) {
		f[machineBrick] = strings.Replace(f[machineBrick], "{machines.list: []}", "{machines.list: ["+inputs+"]}", 1)
	}
}

// value: the sound tree where the one call of the machine brick asks yes or no before it runs, with the question given.
func asking(question string) func(map[string]string) {
	return func(f map[string]string) {
		f[machineBrick] += "    plans: [machines.list]\n    confirms: [machines.list]\n" + question
	}
}

// invariant: every rule bites: one wrong thing in the sound tree is refused, by the rule that owns it, in its words.
func TestEveryRuleBites(t *testing.T) {
	bitten := map[string]bool{}
	for _, fixture := range fixtures {
		files := sound()
		fixture.do(files)
		verdict := judgeOn(t, files, fixture.breaks)
		if !slices.ContainsFunc(verdict[fixture.rule], func(violation string) bool { return strings.Contains(violation, fixture.says) }) {
			t.Errorf("%q does not refuse %s: it says %q, want %q", fixture.rule, fixture.breaks, verdict[fixture.rule], fixture.says)
		}
		bitten[fixture.rule] = true
	}
	for _, rule := range skeleton.Rules {
		if !bitten[rule.Name] {
			t.Errorf("%q has no fixture that proves it bites", rule.Name)
		}
	}
}

// value: what the two rules of test-only code leave alone: each is the sound tree with one more thing in its marked
// place, or with a name that only looks like one.
var kept = []struct {
	rule  string
	keeps string
	do    func(files map[string]string)
}{
	{unproved, "the test of an adapter that runs the suite of its contract and the fake", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/files_test.go"] = "package files_test\n\nimport (\n\t_ \"spwn.sh/primitives/board/specs/gatewaytest\"\n\t_ \"spwn.sh/primitives/board/specs/fake\"\n)\n"
	}},
	{unproved, "a suite that imports the fake beside it", func(f map[string]string) {
		f["primitives/board/specs/gatewaytest/messages.go"] = "package gatewaytest\n\nimport _ \"spwn.sh/primitives/board/specs/fake\"\n"
	}},
	{unproved, "the proof of a brick that imports the stand-in of a brick it needs", func(f map[string]string) {
		f["core/machine/setting/specs/settings_test.go"] = "package specs_test\n\nimport _ \"spwn.sh/core/machine/machine/specs/standin\"\n"
	}},
	{unproved, "the laws that import a suite", func(f map[string]string) {
		f["laws/tree_test.go"] = "package laws_test\n\nimport _ \"spwn.sh/core/engine/specs/extensiontest\"\n"
	}},
	{marked, "a second fake under the marked folder of its owner", func(f map[string]string) {
		f["core/machine/setting/specs/fake/store.go"] = "package fake\n"
	}},
	{marked, "a kit whose name ends in test, under the marked folder", func(f map[string]string) {
		f["core/machine/setting/specs/settingtest/kit.go"] = "package settingtest\n"
	}},
	{marked, "a fake nested deeper under a marked folder", func(f map[string]string) {
		f["primitives/board/specs/journeys/fake/clock.go"] = "package fake\n"
	}},
	{marked, "a product folder called latest, which product code imports", func(f map[string]string) {
		f["primitives/board/internal/domain/latest/latest.go"] = "package latest\n"
		f["primitives/board/internal/application/board.go"] = "package application\n\nimport (\n\t_ \"spwn.sh/primitives/board/internal/domain\"\n\t_ \"spwn.sh/primitives/board/internal/domain/latest\"\n)\n"
		f["primitives/board/internal/domain/latest/latest_test.go"] = "package latest_test\n\nimport _ \"spwn.sh/primitives/board/internal/domain/latest\"\n"
	}},
	{marked, "a product folder called latest that nothing imports yet", func(f map[string]string) {
		f["primitives/board/internal/domain/latest/latest.go"] = "package latest\n"
	}},
	{marked, "an entry of a source called latest, which holds no code", func(f map[string]string) {
		f["extensions/accounts/store/sign-in/latest/entry.yaml"] = "kind: sign-in\nname: latest\n"
	}},
	{marked, "a folder whose name only holds the word fake", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/fakery/fakery.go"] = "package fakery\n"
	}},
	{attested, "a case a real run attested on each system that has its program, whose line has left the list", attestedOnEach},
	{attested, "a case that waits for a real run on its line", func(f map[string]string) {
		f[fakeCase] = fakeCaseSays
		f[fakePending] = "programs/git/cases/get.spec.yaml\n"
	}},
	{storied, "a sentence whose slot a story fills with the name the program answers to", func(f map[string]string) {
		slotted(f, "Spwn is not open. Open it: spwn-next open")
	}},
	{unshared, "the adapter `replaced`, which runs the released engine's list", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/replaced/host.go"] = "package replaced\n\nvar list = []string{\"station\", \"machines\", \"--this-mac\", \"--json\"}\n"
	}},
	{unshared, "the bridge to the released engine, on its socket", func(f map[string]string) {
		f["app/desktop/src/infrastructure/outbound/replaced-engine/native.json"] = "{\"socket\": \"station/engine.sock\", \"override\": \"STATION_ENGINE_SOCKET\"}\n"
	}},
	{unshared, "this tree's own id, and a folder that only ends in the word", func(f map[string]string) {
		f["app/desktop/native/tauri.conf.json"] = "{\"identifier\": \"com.jterrazz.spwn.next\", \"place\": \"workstation/engine.sock\", \"file\": \"a.tart.d\"}\n"
	}},
	{apart, "a proof that runs on the fake systems the root shares", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/specs/systems\"\n)\n"
	}},
	{marked, "the folder TypeScript marks its tests with", func(f map[string]string) {
		f["primitives/spec/package/src/__tests__/check.test.ts"] = "import { check } from '../index';\n"
	}},
	{faces, "what the owner touches, which draws with the renderer and hears the shell", func(f map[string]string) {
		f["app/desktop/src/infrastructure/inbound/window/bar.tsx"] = "import { useState } from 'react';\nimport { listen } from '@tauri-apps/api/event';\n"
	}},
	{faces, "an adapter that reaches the shell", func(f map[string]string) {
		f["app/desktop/src/infrastructure/outbound/shell/macos.ts"] = "import { invoke } from '@tauri-apps/api/core';\n"
	}},
	{faces, "the composition, handed everything of the app", func(f map[string]string) {
		f["app/desktop/src/composition/compose.ts"] = "import { createRoot } from 'react-dom/client';\nimport { getCurrentWindow } from '@tauri-apps/api/window';\n"
	}},
	{faces, "a test of a face that imports the test libraries", func(f map[string]string) {
		f["app/desktop/src/infrastructure/inbound/window/__tests__/window.test.ts"] = "import { render } from '@jterrazz/test';\nimport { expect } from 'vitest';\n"
	}},
	{displayed, "a test of a display that imports the test libraries", func(f map[string]string) {
		f["primitives/board/display/__tests__/thread.test.ts"] = "import { render } from '@jterrazz/test';\nimport { thread } from '../thread';\n"
	}},
	{worded, "the manifest of Cargo, whose first table the tool names", func(f map[string]string) {
		f["app/desktop/native/Cargo.toml"] = "[package]\nname = \"desktop\"\nversion = \"0.0.0\"\n"
	}},
	{worded, "the lock of Cargo, one table of the tool per crate", func(f map[string]string) {
		f["app/desktop/native/Cargo.lock"] = "version = 4\n\n[[package]]\nname = \"desktop\"\n\n[[package]]\nname = \"serde\"\n"
	}},
	{worded, "the manifest of Swift, whose one line the tool names", func(f map[string]string) {
		f["app/desktop/native/macos/menubar/Package.swift"] = "// swift-tools-version:6.0\nimport PackageDescription\n\nlet package = Package(\n    name: \"MenuBar\"\n)\n"
	}},
	{worded, "a page that names the manifest of Swift and its lock", func(f map[string]string) {
		f["app/desktop/README.md"] += "\nThe menu bar is built from `Package.swift`, pinned by `Package.resolved`.\n"
	}},
	{environment, "the one place of the command line that reads who it prints for", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/reader.go"] = "package terminal\n\nimport \"os\"\n\nvar plain = os.Getenv(\"NO_COLOR\")\n"
	}},
	{presented, "a presenter handed a document, which draws with the generic UI", func(f map[string]string) {
		f["app/cli/presentation/ui/table.go"] = "package ui\n\nimport _ \"strings\"\n"
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport (\n\t_ \"spwn.sh/app/cli/presentation/ui\"\n\t_ \"spwn.sh/core/machine/machine/contract\"\n)\n"
	}},
	{presented, "the generic presenter, which draws the blocks of a page", func(f map[string]string) {
		f["app/cli/presentation/presenter/blocks.go"] = "package presenter\n\nimport _ \"spwn.sh/core/kernel/page\"\n"
	}},
	{drawn, "every call of the core, drawn or waiting", func(f map[string]string) {
		f["app/cli/presentation/presenter/presenters.go"] = soundPresenters
		f["app/cli/presentation/presenter/pending.txt"] = soundDrawnPending
	}},
	{undecided, "a presenter that ranges and receives", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nfunc each(rows []int, said <-chan int) {\n\tfor _, row := range rows {\n\t\t_ = row\n\t}\n\t_ = \"a < b\"\n}\n"
	}},
	{readers, "the terminal adapter that reads who reads", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/reader.go"] = "package terminal\n\nimport \"os\"\n\nvar _, agent = os.LookupEnv(\"CLAUDECODE\")\n"
	}},
	{sentences, "the words of a command, which are no sentence", func(f map[string]string) {
		f["app/cli/application/command/parse.go"] = "package command\n\nconst bare = \"machines list\"\n"
	}},
	{sentences, "the tag of a field, which is no sentence", func(f map[string]string) {
		f["app/cli/presentation/ui/row.go"] = "package ui\n\ntype row struct {\n\tName string `json:\"name\" help:\"the name of it\"`\n}\n"
	}},
	{nouns, "a brick that gives calls under the noun of a brick it needs", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] = brick("image", "outline", "needs: [core/machine/machine]\n", "publishes:\n    calls: [machines.snapshot]\n")
	}},
	{shadowed, "the brick that answers the word that stands alone", func(f map[string]string) {
		f["core/machine/overview/README.md"] = outlined("overview", "It is overview.")
		f["core/machine/overview/brick.yaml"] = brick("overview", "outline", "publishes:\n    calls: [overview.read]\n")
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: overview.read, because: 'It is read.'}\n"
	}},
	{commanded, "the command whose call has another name, with its reason", func(f map[string]string) {
		f["core/machine/overview/README.md"] = outlined("overview", "It is overview.")
		f["core/machine/overview/brick.yaml"] = brick("overview", "outline", "publishes:\n    calls: [overview.read]\n")
		f["app/cli/commands.yaml"] += "    - {name: overview, group: spwn}\nexceptions:\n    - {command: overview, call: overview.read, because: 'It is read.'}\n"
	}},
	{flow, "the adapter that draws the generic UI, through its port", func(f map[string]string) {
		f["app/cli/application/gateway/terminal.go"] = "package gateway\n"
		f["app/cli/presentation/ui/table.go"] = "package ui\n"
		f["app/cli/infrastructure/outbound/terminal/draw.go"] = "package terminal\n\nimport (\n\t_ \"spwn.sh/app/cli/application/gateway\"\n\t_ \"spwn.sh/app/cli/presentation/ui\"\n)\n"
	}},
	{mute, "a presenter that formats a value", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nimport \"fmt\"\n\nfunc Draw(count int) string { return fmt.Sprintf(\"%d\", count) }\n"
	}},
	{data, "the JSON form, which writes the document of a contract", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/data/json.go"] = "package data\n\nimport (\n\t_ \"encoding/json\"\n\t_ \"spwn.sh/core/machine/machine/contract\"\n)\n"
	}},
	{storied, "a refusal told by the run that says its sentence and exits with its status", func(f map[string]string) {
		f["app/cli/specs/stories/board/closed.spec.yaml"] = "description: 'Nothing is posted while Spwn is closed.'\nruns:\n    - command: 'board post dev hello'\n      exit: 3\n      stderr: |\n          Spwn is not open.\n"
		f["app/cli/specs/stories/pending.txt"] = "command machines list\nrefusal machines list not-open\ncommand open\nword aside\noption --json\noption --quiet\noption --on\noption --help\noption --version\n"
	}},
	{storied, "a failure told by the run that says its sentence and exits with its status", func(f map[string]string) {
		f[goneFile] = gone
		f["app/cli/specs/stories/machines/gone.spec.yaml"] = "description: 'A machine that is gone is said.'\nruns:\n    - command: 'machines list'\n      exit: 2\n      stderr: |\n          the machine is gone\n            repair: list them\n"
		f["app/cli/specs/stories/pending.txt"] = strings.Replace(soundPending, "command machines list\n", "", 1)
	}},
	{shaped, "a call that says what it acts on, the shape of its JSON, a secret, a default and what is never given together", func(f map[string]string) {
		f[goneFile] = gone
		taking("{name: machine, as: argument, of: machines, required: true, subject: true}, {name: input, as: option, takes: json, shape: machines.wanted}, {name: token, as: option, takes: secret}, {name: state, as: option, among: [on, off], default: on, without: [input]}")(f)
		f[machineBrick] = strings.Replace(f[machineBrick], "refuses: {machines.list: []}", "refuses: {machines.list: [machines.gone]}", 1)
	}},
	{questioned, "a call that asks and says its question, what it does and what is lost", asking("    questions: {machines.list: {title: 'Stop it?', detail: 'It stops.', loses: 'What was not saved.'}}\n")},
	{questioned, "an extension whose call asks and says its question", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "bare: true", "bare: true, plans: true, confirms: true, question: {title: 'Stop it?', detail: 'It stops.', loses: 'What was not saved.'}", 1)
	}},
	{toned, "a presenter that gives a row a tone the command line declares", func(f map[string]string) {
		f["app/cli/presentation/presenter/machines.go"] = "package presenter\n\nvar row = Row{Tone: \"quiet\"}\n"
	}},
	{beside, "a brick that reads a folder the system keeps for itself", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst privacy = \"Library/Application Support/com.apple.TCC/TCC.db\"\n"
	}},
	{readable, "a failure written whole, and a finding whose sentence is joined where it is", func(f map[string]string) {
		f[goneFile] = gone
		f["extensions/accounts/internal/application/signins.go"] += "\nvar expired = []extension.Finding{{Says: fmt.Sprintf(\"the sign-in to %s has expired\", name), Repair: \"sign in\"}, {Says: found.Says}}\n"
	}},
	{toned, "the one adapter that knows who reads, which writes the escape", func(f map[string]string) {
		f["app/cli/infrastructure/outbound/terminal/colour.go"] = "package terminal\n\nconst red = \"\\x1b[31m\"\n"
	}},
	{beside, "the brick that reads how the program runs, which writes the leaf", func(f map[string]string) {
		f["core/kernel/configuration/roots.go"] = "package configuration\n\nconst Leaf = \"spwn-next\"\n\nconst state = \".local/state/spwn-next\"\n"
	}},
	{commanded, "a command that asks a call of another noun and says why", func(f map[string]string) {
		f["app/cli/commands.yaml"] = strings.Replace(soundCommands, "{name: machines list, group: machine}", "{name: machines list, group: machine, asks: {board.post: 'It says what it listed.'}}", 1)
	}},
	{shaped, "a call that takes an argument, an option of a kind, a word among a few and a switch", taking("{name: machine, as: argument, of: machines, required: true}, {name: lines, as: option, takes: number}, {name: state, as: option, among: [on, off]}, {name: follow, as: switch}")},
	{shaped, "a text held to a grammar, and a name held to its own", taking("{name: name, as: argument, takes: text, grammar: name}, {name: label, as: option, takes: text, grammar: free}")},
	{paged, "an extension whose one page is blocks: a presenter in Go, and no TypeScript", blocks},
	{layers, "a presenter, which imports the contract of its unit and is imported by its value", func(f map[string]string) {
		blocks(f)
		f["extensions/accounts/extension.go"] = strings.Replace(accountsValue, "\t_ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n", "\t_ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n\t_ \"spwn.sh/extensions/accounts/page\"\n", 1)
	}},
	{anatomy, "an extension that holds a folder of presenters", blocks},
	{unproved, "the program that lists the extension named as the marker", markerNamed},
	{marked, "the fake of the extension named as the marker, under its own marked folder", markerNamed},
	{unnamed, "the marked folders of the tree, beside the extension named as the marker", markerNamed},
	{faces, "the bridge, which imports what is replaced", bridge},
	{bridged, "the bridge, which imports what is replaced", bridge},
	{composed, "the bridge, named by the composition and filling a gateway", bridge},
	{composed, "the proofs of the desktop, which compose what stands in for the engine", func(f map[string]string) {
		f["app/desktop/specs/website/__setup__/demoed.ts"] = "import { demoEngine } from '../../../src/infrastructure/outbound/demo/demo';\n"
	}},
	{silent, "the bridge, the one place that says the old words", bridge},
	{silent, "the records of the reference and the differences decided from them, which say the words the reference drew", func(f map[string]string) {
		f["app/desktop/specs/website/measure/reference/04-agent-overview.cr.json"] = "{ \"text\": \"2 worlds running, on world-1\" }\n"
		f["app/desktop/specs/website/measure/__setup__/states.ts"] = "export const words = [['worlds', 'sandboxes']];\n"
	}},
}

// value: one case of a fake system, as a fixture writes it, the list of what waits for a real run, and the rows a
// real run writes.
const (
	fakeCase     = "specs/systems/programs/git/cases/get.spec.yaml"
	fakeCaseSays = "description: set\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global commit.gpgsign true\n      exit: 0\n"
	fakePending  = "specs/systems/pending.txt"
	fakeRows     = "specs/systems/attested/ubuntu-24.04.yaml"
	fakeRowsMac  = "specs/systems/attested/macos.yaml"
	ubuntuImage  = "ghcr.io/cirruslabs/ubuntu:24.04"
	macosImage   = "ghcr.io/cirruslabs/macos-tahoe-base:latest"
)

// value: the row a real run on an image writes for the one case of the fixtures, as it was when the run read it.
func attestation(read, image string) string {
	sum := sha256.Sum256([]byte(read))
	return "- case: programs/git/cases/get.spec.yaml\n  hash: sha256:" + hex.EncodeToString(sum[:]) + "\n  image: " + image + "\n  program: git 2.43.0\n"
}

// value: the one case of the fixtures, attested by a real run on each of the two systems that have git.
func attestedOnEach(f map[string]string) {
	f[fakeCase] = fakeCaseSays
	f[fakeRows] = attestation(fakeCaseSays, ubuntuImage)
	f[fakeRowsMac] = attestation(fakeCaseSays, macosImage)
}

// value: the one bridge of the table, sound: it fills a gateway with what is replaced, and the composition names it.
const bridgePath = "app/desktop/src/infrastructure/outbound/replaced-engine"

func bridge(f map[string]string) {
	f["app/desktop/src/application/gateway/engine.ts"] = "export interface Engine { ask(call: string): Promise<unknown> }\n"
	f[bridgePath+"/engine.ts"] = "// the engine of today, set aside under __legacy__\nimport type { Engine } from '../../../application/gateway/engine';\nimport { client } from '../../../../../../__legacy__/machines/client';\n\nexport const engine: Engine = { ask: (call) => client(call) };\n"
	f["app/desktop/src/composition/compose.ts"] = "import { engine } from '../infrastructure/outbound/replaced-engine/engine';\n"
}

// invariant: the two rules of test-only code refuse nothing that is in its place: a proof imports what is marked, and
// what is marked holds a fake, a stand-in or a suite at any depth.
// value: the sound tree whose sentence `not-open` holds the slot of the program's name, told by one story with the
// line it is given, and no longer waiting on the pending list.
func slotted(f map[string]string, said string) {
	f["app/cli/messages.yaml"] = strings.Replace(soundMessages, "'Spwn is not open.'", "'Spwn is not open. Open it: {program} open'", 1)
	f["app/cli/specs/stories/closed.spec.yaml"] = "description: 'Closed, it says so.'\nruns:\n    - command: 'machines list'\n      exit: 3\n      stderr: |\n          " + said + "\n"
	pending := soundPending
	for _, told := range []string{"command machines list\n", "refusal machines list not-open\n", "message not-open\n", "exit 3\n"} {
		pending = strings.Replace(pending, told, "", 1)
	}
	f["app/cli/specs/stories/pending.txt"] = pending
}

func TestTestOnlyCodeInItsPlaceIsKept(t *testing.T) {
	for _, fixture := range kept {
		files := sound()
		fixture.do(files)
		if said := judge(t, files)[fixture.rule]; len(said) > 0 {
			t.Errorf("%q refuses %s: it says %q", fixture.rule, fixture.keeps, said)
		}
	}
}
