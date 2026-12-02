package skeleton_test

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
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
	"spwn.sh/core/kernel/channel"

	"spwn.sh/core/kernel/generator"
	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/plugin"
	"spwn.sh/extensions/example"
	"spwn.sh/primitives/quality"
	"spwn.sh/primitives/quality/specs/qualitytest"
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
// program's list; for the API, its exported surface. The marks a brick.yaml writes by hand (asks, watches, `here`) are
// held to what its calls declare.
func TestWhatIsGeneratedIsFresh(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	composed, err := app.Compose(nil, nil, "", "", nil)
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
		asks, names, yes := tree.Asks, tree.Names, tree.Yes
		if brick.Extension != nil {
			value, known := values[name]
			if !known {
				t.Errorf("%s: an extension no program lists, and not the specimen: list it in a program, or delete its folder", brickPath)
				continue
			}
			fresh(t, brickPath+"/extension.yaml", host.Manifest(value))
			metas = nil
			for _, handler := range host.Calls(value, nil, nil) {
				metas = append(metas, handler.Meta())
			}
			asks = func(name string) bool {
				return slices.ContainsFunc(value.Commands, func(c extension.Command) bool { return c.Call == name && (c.Confirms || c.Names) })
			}
			names = func(name string) bool {
				return slices.ContainsFunc(value.Commands, func(c extension.Command) bool { return c.Call == name && c.Names })
			}
			yes = func(name string) bool {
				return slices.ContainsFunc(value.Commands, func(c extension.Command) bool { return c.Call == name && c.Confirms })
			}
		}
		for _, meta := range metas {
			if meta.Confirms != asks(meta.Name) {
				t.Errorf("%s: the call %s asks before it runs: %v, and its declaration says %v", brickPath, meta.Name, meta.Confirms, asks(meta.Name))
			}
			if typed := meta.Names != "" || meta.Word != ""; typed && !names(meta.Name) || !typed && names(meta.Name) && !yes(meta.Name) {
				t.Errorf("%s: the call %s asks a name or a word typed after --confirm: %v, and its declaration says %v", brickPath, meta.Name, typed, names(meta.Name))
			}
			if brick.Extension == nil && meta.Watch != tree.Watches(meta.Name) {
				t.Errorf("%s: the call %s answers again at each change: %v, and its declaration says %v", brickPath, meta.Name, meta.Watch, tree.Watches(meta.Name))
			}
			if listed := slices.Contains(brick.Publishes.Here, meta.Name); brick.Extension == nil && (meta.Here != nil) != listed {
				t.Errorf("%s: the call %s declares `Here`: %v, and its brick.yaml lists it under `here`: %v", brickPath, meta.Name, meta.Here != nil, listed)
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
	fresh(t, "app/desktop/native/src/acts.generated.rs", acts(composed.Parts))
	fresh(t, "app/desktop/src/infrastructure/outbound/replaced-engine/tree.generated.ts", bridgeTree(t))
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
	marked, _ := os.ReadFile(root + "/docs/reference/channels.md")
	if err := channel.Raised(string(marked)); err != nil {
		t.Fatal(err)
	}
	fresh(t, "docs/reference/channels.md", channel.Page(app.Program, composed.Channels))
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
		if name, isDocument := strings.CutSuffix(entry.Name(), ".yaml"); isDocument {
			written, err := os.ReadFile(root + "/store/plugins/" + entry.Name())
			if err != nil {
				t.Fatal(err)
			}
			documents["the plugin "+name] = string(written)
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
		_, refusals := described.Document.Judge("clock.yaml", []byte(document))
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

// invariant: what comes free from a description holds for every document the gate lists: generated documents are read
// whole, each print reads back the same, each mutation is refused at its property under its obligation, and the
// independent judge agrees with the reading on all of them.
func TestEveryDescribedDocumentHoldsWhatComesFree(t *testing.T) {
	for _, described := range skeleton.Documents {
		for _, fault := range schema.Generated(described.Document, 128) {
			t.Errorf("%s: %s", described.Schema(), fault)
		}
		documents := map[string]string{}
		for seed := range 64 {
			valid := schema.Generate(described.Document, uint64(seed))
			documents[fmt.Sprintf("generated %d", seed)] = string(schema.Print(valid))
			for _, m := range schema.Mutations(described.Document, valid) {
				documents[fmt.Sprintf("generated %d, %s %s", seed, m.Property, m.Obligation)] = string(schema.Print(m.Document))
			}
		}
		if apart, _, _ := disagreements(t, described, generator.JSONSchema(described.Document), documents); len(apart) > 0 {
			t.Errorf("%s: the reading and the generated schema disagree on %q", described.Schema(), apart)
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
	alone, refusals := plugin.Document.Judge("clock.yaml", []byte("kind: plugin\nsummary: 'The clock.'\nsettings:\n    - {name: timezone, summary: 'The zone.', values: [utc]}\n"))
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

// invariant: the coverage bites: with the specimen alone every concept it gives is covered and the grants and the
// programs of root it does not declare are not, a concept named by its field when its values are no type of the API,
// and a list of outlines covers nothing.
func TestAConceptNoLivingExtensionUsesIsSeen(t *testing.T) {
	var unused []string
	for _, concept := range skeleton.Coverage([]extension.Extension{example.Extension()}) {
		if len(concept.By) == 0 {
			unused = append(unused, concept.Concept)
		}
	}
	if !slices.Equal(unused, []string{"Opt", "Grant `host-files`", "Grant `run-as-root`", "Grant `home-files`", "AdminPlan", "Home", "Opens", "Ends"}) {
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
	list, head := "{}", "import type { CodedPage } from '@spwn/extension';\n"
	if len(names) > 0 {
		list, head = "{ "+strings.Join(names, ", ")+" }", head+"\n"+strings.Join(imports, "")
	}
	return head +
		"\n/** The body of every coded page this build draws, by the name its page gives; written by `make skeleton-generate` from the list of the program. */\n" +
		"export const pages: Record<string, CodedPage> = " + list + ";\n"
}

// invariant: what an extension contributes to the desktop is read from the list of the program, in its order: the
// checks and the histories it declares, by their names, which an engine answers; its name; whether it is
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
		var checks, histories []string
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
		rows = append(rows, fmt.Sprintf("    {\n        checks: %s,\n        histories: %s,\n%s        name: '%s',\n        outline: %t,\n        space: '%s',\n        title: '%s',\n    },\n",
			quoted(checks), quoted(histories), listed, part.Name, part.Outline != nil, part.Space, title))
	}
	return "import type { Contribution } from '../application/gateway/engine.ts';\n" +
		"\n/** Every extension of the program, in its order, with the names it declares that an engine answers, the space it adds to and the title of its entry; written by `make skeleton-generate` from the list of the program. */\n" +
		"export const contributions: readonly Contribution[] = [\n" + strings.Join(rows, "") + "];\n"
}

// invariant: the acts the process of the desktop lets through to the engine are the ones the pages of the program
// declare, read from the list of the program, each once and in the order of their names: a call no page offers never
// leaves the window, and no file of the desktop names an extension's call by hand.
func acts(parts []extension.Extension) string {
	var offered []string
	for _, part := range parts {
		for _, shown := range part.Pages {
			offered = append(offered, shown.Acts...)
		}
	}
	slices.Sort(offered)
	offered = slices.Compact(offered)
	var b strings.Builder
	b.WriteString("// value: the calls a button of a page of the program makes, the acts the desktop asks of the engine; written by\n")
	b.WriteString("// `make skeleton-generate` from the pages the program lists.\n")
	fmt.Fprintf(&b, "pub const ACTS: [&str; %d] = [\n", len(offered))
	for _, act := range offered {
		fmt.Fprintf(&b, "    %q,\n", act)
	}
	b.WriteString("];\n")
	return b.String()
}

// value: the recording of what the bridge's tree answers for the world of two Macs, the source of its generated groups.
const bridgeRecording = "app/desktop/specs/navigation/navigation.read.json"

// invariant: the groups of the tree the bridge to the replaced engine answers are its recording's, space by space and
// in its order, each entry by its label and its mark: the bridge writes none by hand, and fills only the group of the
// machines, which the recording holds for the world it was made of, with the machines its engine lists.
func bridgeTree(t *testing.T) string {
	t.Helper()
	raw, err := os.ReadFile(root + "/" + bridgeRecording)
	if err != nil {
		t.Fatal(err)
	}
	type group struct {
		Title   string `json:"title"`
		Entries []struct {
			Label string `json:"label"`
			Mark  string `json:"mark"`
		} `json:"entries"`
	}
	var tree map[string][]group
	if err := json.Unmarshal(raw, &tree); err != nil {
		t.Fatalf("%s: %v", bridgeRecording, err)
	}
	var spaces []string
	for _, space := range []string{"agent", "machine", "os"} {
		var groups []string
		for _, given := range tree[space] {
			entries := make([]string, len(given.Entries))
			for i, entry := range given.Entries {
				entries[i] = fmt.Sprintf("{ label: '%s', mark: '%s' }", entry.Label, entry.Mark)
			}
			if given.Title == "Machines" {
				entries = nil
			}
			listed := "[" + strings.Join(entries, "") + "]"
			if len(entries) > 1 {
				listed = "[\n                " + strings.Join(entries, ",\n                ") + ",\n            ]"
			}
			titled := ""
			if given.Title != "" {
				titled = "            title: '" + given.Title + "',\n"
			}
			groups = append(groups, "        {\n            entries: "+listed+",\n"+titled+"        },\n")
		}
		spaces = append(spaces, "    "+space+": [\n"+strings.Join(groups, "")+"    ],\n")
	}
	return "import type { Space } from '@spwn/extension';\n" +
		"\ntype Recorded = {\n    readonly entries: readonly { readonly label: string; readonly mark: string }[];\n    readonly title?: string;\n};\n" +
		"\n/** The groups of the tree of each space, as the recording of this adapter holds them, each entry by its label and its mark, the group of the machines empty in its place; written by `make skeleton-generate` from `specs/navigation/navigation.read.json`. */\n" +
		"export const recorded: Readonly<Record<Space, readonly Recorded[]>> = {\n" + strings.Join(spaces, "") + "};\n"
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

// value: how much of a report a crossing shows on the page, under the length a fenced block may run.
const shownLines = 12

// value: the page of the borders: every rule, what tempting crossings print, the proofs that run the program, and who
// may see whom.
func page(t *testing.T, tree skeleton.Tree) string {
	var b strings.Builder
	b.WriteString("# The borders\n\nGenerated by `make skeleton-generate` from the rules, their fixtures and the declarations; never edited by hand.\n\n## The rules\n\n")
	b.WriteString("`make skeleton-borders` prints them, each with its verdict on the repository and the number of fixtures that prove it bites. Each is a rule of the engine of `primitives/quality`, one file named by its id, family by family; what it says of each of its fixtures is kept whole in `reports/<id>.txt`.\n")
	counts := map[string]int{}
	for _, fixture := range fixtures {
		counts[idOf(fixture.rule)]++
	}
	for _, fixture := range historyFixtures {
		counts[idOf(fixture.rule)]++
	}
	b.WriteString(quality.Page(skeleton.Families, skeleton.Rules, counts))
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
		said := judgeOn(t, files, fixture.breaks)[fixture.rule]
		id := idOf(fixture.rule)
		fmt.Fprintf(&b, "\n### %s\n\nRule: %s %s.\n\n```text\n%s\n```\n", fixture.shown, id, fixture.rule, strings.Join(said[:min(len(said), shownLines)], "\n"))
		if len(said) > shownLines {
			fmt.Fprintf(&b, "\nAnd %d lines more, the whole report in `reports/%s.txt`.\n", len(said)-shownLines, id)
		}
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

		"core/kernel/call/call.ts":                "export {};\n",
		"core/kernel/call/__tests__/call.test.ts": "export {};\n",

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
		"primitives/journal/README.md":                                 bordered("journal", "It is journal."),
		"primitives/journal/brick.yaml":                                brick("journal", "living", "needs: [core/kernel/call]\n"),
		"primitives/journal/contract/journal.go":                       "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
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
		"extensions/accounts/store/sign-in/gh.yaml":                  "kind: sign-in\n",
		"extensions/awake/README.md":                                 outlined("awake", "It is awake."),
		"extensions/awake/extension.yaml":                            strings.Replace(manifest("awake", "keys: [awake]\npages:\n    - {id: awake, title: Awake, icon: layers, order: 2}\n"), "living", "outline", 1),
		"extensions/awake/extension.go":                              "package awake\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n",
		"extensions/storage/README.md":                               bordered("storage", "It is storage."),
		"extensions/storage/extension.yaml":                          manifest("storage"),
		"extensions/storage/extension.go":                            "package storage\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n",

		"ui/README.md":                     bordered("ui", "It is ui."),
		"ui/zone.yaml":                     zone("ui"),
		"ui/theme/README.md":               bordered("theme", "It is theme."),
		"ui/theme/brick.yaml":              strings.Replace(brick("theme", "living"), "language: go", "language: typescript", 1),
		"ui/theme/package/src/tone.ts":     "export const tone = 'calm';\n",
		"store/README.md":                  bordered("store", "It is store."),
		"store/zone.yaml":                  zone("store", "imports: [core/plugin]\neffects: {purpose: 'It is an effect.'}\nkinds:\n    - {kind: plugins, purpose: 'It is plugins.', owner: core/machine/setting, status: living}\n"),
		"store/store.go":                   "package store\n\nimport (\n\t_ \"spwn.sh/core/plugin\"\n\t_ \"spwn.sh/store/plugins/timezone\"\n)\n",
		"store/plugins/README.md":          readme("plugins", "It is plugins."),
		"store/plugins/timezone.yaml":      "kind: plugin\nsummary: 'The clock.'\nsettings:\n    - {name: timezone, summary: 'The zone.', effect: true}\n",
		"store/plugins/timezone/effect.go": "package timezone\n\nimport _ \"spwn.sh/core/plugin\"\n",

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

func judge(t *testing.T, files map[string]string) map[string][]string {
	t.Helper()
	return judgeOn(t, files, "")
}

// value: the tree of these files, whose cases are judged by the run on fake systems the fixture that breaks this
// hands, else by each document's own.
func loaded(t *testing.T, files map[string]string, breaks string) skeleton.Tree {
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
	return tree
}

// value: what every rule says of that tree, by the rule's name.
func judgeOn(t *testing.T, files map[string]string, breaks string) map[string][]string {
	t.Helper()
	tree := loaded(t, files, breaks)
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
	typed        = "no test types what a system answers"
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
	noKind     = "- does: 'no kind'\n  proves: ['. no-kind']\n  given: \"summary: 'The clock.'\\nsettings:\\n    - {name: zone, summary: 'The zone.'}\\n\"\n  says: ['1:1: it has no `kind`: a plugin opens with `kind: plugin`']\n"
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
	soundSlots    = "envelope:\n    - {key: data, holds: 'The document.'}\n    - {key: citation, holds: 'Where it is read.', empty: true}\n    - {key: machine, holds: 'The machine named.', empty: true}\n"
	soundNotice   = "package page\n\nfunc (Notice) block() string { return \"notice\" }\n\ntype (\n\tNotice struct {\n\t\tAction Button `json:\"action,omitempty\"`\n\t\tDetail string `json:\"detail\"`\n\t}\n)\n"
	soundPage     = "type Page struct {\n\tID string `json:\"id\"`\n}\n"
	soundIcons    = "package page\n\ntype Icon string\n\nconst (\n\tKeyIcon    Icon = \"key\"\n\tLayersIcon Icon = \"layers\"\n)\n"
	soundEnvelope = "package data\n\ntype envelope struct {\n\tData     any  `json:\"data\"`\n\tCitation *int `json:\"citation\"`\n\tMachine  *string `json:\"machine\"`\n}\n"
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
		read, _, refusals := plugin.Document.Parse("tool.yaml", document)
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

const installsCask = "- does: 'a tool that gives casks'\n  proves: ['app.installs effect']\n  given: \"kind: plugin\\nsummary: 'A tool.'\\napp:\\n    installs: [cask]\\n    methods:\\n        - {os: macos, cask: tool}\\n\"\n  says: []\n"

var fixtures = slices.Concat(
	fixturesI01,
	fixturesI02,
	fixturesI03,
	fixturesI04,
	fixturesI05,
	fixturesI06,
	fixturesI07,
	fixturesI08,
	fixturesI09,
	fixturesI10,
	fixturesI11,
	fixturesI13,
	fixturesI14,
	fixturesI15,
	fixturesI16,
	fixturesI17,
	fixturesV01,
	fixturesV02,
	fixturesV03,
	fixturesV04,
	fixturesA03,
	fixturesA04,
	fixturesA07,
	fixturesA08,
	fixturesR01,
	fixturesF01,
	fixturesF02,
	fixturesF05,
	fixturesF08,
	fixturesT03,
	fixturesE06,
	fixturesG04,
	fixturesC03,
	fixturesS01,
	fixturesS02,
	fixturesS03,
	fixturesS07,
	fixturesS08,
	fixturesS09,
	fixturesS10,
	fixturesS11,
	fixturesS12,
	fixturesS13,
	fixturesS14,
	fixturesK01,
	fixturesK02,
	fixturesK05,
	fixturesD01,
	fixturesD02,
	fixturesD04,
	fixturesD05,
	fixturesD07,
	fixturesD08,
	fixturesP01,
	fixturesP02,
	fixturesP03,
	fixturesP04,
	fixturesP05,
	fixturesP06,
	fixturesL01,
	fixturesL02,
	fixturesL03,
	fixturesL04,
	fixturesL05,
	fixturesL06,
	fixturesL07,
	fixturesL08,
	fixturesL09,
	fixturesL10,
	fixturesL11,
	fixturesL12,
	fixturesL13,
	fixturesL14,
	fixturesL15,
	fixturesL16,
	fixturesL17,
	fixturesL18,
	fixturesL19,
	fixturesL20,
	fixturesL21,
	fixturesM01,
	fixturesM02,
	fixturesM03,
	fixturesM04,
	fixturesM05,
	fixturesV05,
	fixturesT01,
	fixturesT02,
	fixturesT04,
	fixturesT05,
	fixturesT06,
	fixturesE01,
	fixturesE02,
	fixturesE03,
	fixturesE04,
	fixturesE05,
	fixturesE07,
	fixturesW01,
	fixturesW02,
	fixturesW03,
	fixturesW04,
)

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

// value: the id of the rule a fixture names by its name.
func idOf(name string) string {
	at := slices.IndexFunc(skeleton.Rules, func(rule skeleton.Rule) bool { return rule.Name == name })
	if at < 0 {
		return name
	}
	return skeleton.Rules[at].ID
}

// invariant: every rule bites: one wrong thing in the sound tree is refused, by the rule that owns it, in exactly the
// words its reports keep.
func TestEveryRuleBites(t *testing.T) {
	var held []qualitytest.Fixture[skeleton.Tree]
	for _, fixture := range fixtures {
		held = append(held, qualitytest.Fixture[skeleton.Tree]{Rule: idOf(fixture.rule), Breaks: fixture.breaks, Tree: func(t *testing.T) skeleton.Tree {
			files := sound()
			fixture.do(files)
			return loaded(t, files, fixture.breaks)
		}})
	}
	for _, crossing := range historyFixtures {
		log := crossing.log
		held = append(held, qualitytest.Fixture[skeleton.Tree]{Rule: idOf(crossing.rule), Breaks: crossing.breaks, Tree: func(t *testing.T) skeleton.Tree {
			tree := loaded(t, sound(), "")
			tree.History = history(log)
			return tree
		}})
	}
	qualitytest.Bites(t, skeleton.Families, skeleton.Rules, loaded(t, sound(), ""), held, "reports", *update)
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
		f["extensions/accounts/store/sign-in/latest.yaml"] = "kind: sign-in\n"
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
	{silent, "the adapter `replaced`, which says the name of the program it runs", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/replaced/host.go"] = "package replaced\n\nvar list = []string{\"station\", \"machines\", \"--this-mac\", \"--json\"}\n"
	}},
	{unshared, "the bridge to the released engine, on its socket", func(f map[string]string) {
		f["app/desktop/src/infrastructure/outbound/replaced-engine/native.json"] = "{\"socket\": \"station/engine.sock\", \"override\": \"STATION_ENGINE_SOCKET\"}\n"
	}},
	{unshared, "this tree's own id, and a folder that only ends in the word", func(f map[string]string) {
		f["app/desktop/native/tauri.conf.json"] = "{\"identifier\": \"com.jterrazz.spwn.next\", \"place\": \"workstation/engine.sock\", \"file\": \"a.tart.d\"}\n"
	}},
	{imports, "a proof of an extension that makes up a program and runs on the fake systems", func(f map[string]string) {
		f["extensions/accounts/specs/accounts_test.go"] = "package specs_test\n\nimport (\n\t_ \"spwn.sh/core/engine/specs/extensiontest\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/specs/systems\"\n\t_ \"spwn.sh/specs/systems/program\"\n)\n"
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
		f["app/desktop/specs/website/__setup__/states.ts"] = "export const words = [['worlds', 'sandboxes']];\n"
	}},
	{held, "a record of the engine's memory, the description its store is declared with", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = memoryRecord
		f["core/machine/machinefile/internal/application/kept.go"] = memoryStore
	}},
	{held, "a record of the engine's memory, declared under another name of the record brick", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = memoryRecord
		f["core/machine/machinefile/internal/application/kept.go"] = "package application\n\nimport (\n\tkept \"spwn.sh/core/kernel/record\"\n\tdescribed \"spwn.sh/core/machine/machinefile/contract\"\n)\n\nvar Store = kept.Declare(\"machinefile.kept\", kept.Kept, described.Kept)\n"
	}},
	{held, "a record of the engine's memory, made by the function its store is declared with", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = memoryMade
		f["core/machine/machinefile/internal/application/kept.go"] = memoryMadeStore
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

// invariant: the two rules of test-only code refuse nothing that is in its place: a proof imports what is marked, and
// what is marked holds a fake, a stand-in or a suite at any depth.
func TestTestOnlyCodeInItsPlaceIsKept(t *testing.T) {
	for _, fixture := range kept {
		files := sound()
		fixture.do(files)
		if said := judge(t, files)[fixture.rule]; len(said) > 0 {
			t.Errorf("%q refuses %s: it says %q", fixture.rule, fixture.keeps, said)
		}
	}
}
