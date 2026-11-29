package skeleton_test

import (
	"flag"
	"fmt"
	"os"
	"path"
	"regexp"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/apps/spwn"
	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/generator"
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

func metasOf(handlers []call.Handler) map[string][]call.Meta {
	calls := map[string][]call.Meta{}
	for _, handler := range handlers {
		meta := handler.Meta()
		calls[meta.Brick()] = append(calls[meta.Brick()], meta)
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
	composed, err := spwn.Compose()
	if err != nil {
		t.Fatal(err)
	}
	calls := metasOf(composed.Calls)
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
		metas := calls[name]
		delete(calls, name)
		if brick.Extension != nil {
			value, known := values[name]
			if !known {
				t.Errorf("%s: an extension no program lists, and not the specimen: list it in a program, or delete its folder", brickPath)
				continue
			}
			fresh(t, brickPath+"/extension.yaml", host.Manifest(value))
			metas = metasOf(host.Calls(value, nil))[name]
		}
		if len(metas) == 0 {
			continue
		}
		fresh(t, brickPath+"/skill/SKILL.md", generator.Skill(spwn.Program, name, brick.Purpose, metas))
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
	for name := range calls {
		t.Errorf("the program composes calls of %q, which is no unit of the tree", name)
	}
	fresh(t, "apps/spwn/window/src/displays.generated.ts", displays(t, composed.Parts, units))
	fresh(t, "docs/reference/configuration.md", generator.Reference(spwn.Program, "configuration.yaml", composed.Sections))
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
	fresh(t, skeleton.CoveragePage, skeleton.CoverageOf(living(spwn.Extensions), manifests))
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
	alone := plugin.Manifest{Settings: []plugin.Setting{{Name: "timezone", Values: []string{"utc"}}}}
	used := map[string]bool{}
	for _, point := range skeleton.PluginCoverage(map[string]plugin.Manifest{"clock": alone}) {
		used[point.Concept] = len(point.By) > 0
	}
	for point, want := range map[string]bool{"settings": true, "settings.name": true, "settings.values": true, "settings.effect": false, "settings.files.to": false, "app": false, "app.methods.script.url": false, "skills.from.repo": false, "requires": false} {
		if got, known := used[point]; !known || got != want {
			t.Errorf("%s: used is %v and known is %v, want used %v", point, got, known, want)
		}
	}
	for _, key := range []string{"manifest", "kind", "name", "summary"} {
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
	covered := skeleton.Coverage(living(spwn.Extensions))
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
	if declared := len(tree.Bricks) + len(tree.Hosts) + len(tree.Units); listed <= declared {
		t.Errorf("the map lists %d units, and the tree declares %d bricks, hosts and units beside the API and the kinds of the shelf", listed, declared)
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

// value: the displays of the window, written from the program's list: one import per tab a part of the program
// gives, from the folder of the unit that gives it. The window names no display by hand.
func displays(t *testing.T, parts []extension.Extension, units map[string]string) string {
	t.Helper()
	var imports, names []string
	for _, part := range parts {
		for _, tab := range part.Tabs {
			unit, known := units[part.Name]
			if !known {
				t.Fatalf("%s gives a tab, and is no unit of the tree", part.Name)
			}
			imports = append(imports, fmt.Sprintf("import { %s } from '../../../../%s/display/%s.ts';\n", tab.Display, unit, tab.Display))
			names = append(names, tab.Display)
		}
	}
	from := func(line string) string { return line[strings.Index(line, " from "):] }
	slices.SortFunc(imports, func(a, b string) int { return strings.Compare(from(a), from(b)) })
	slices.Sort(names)
	return "import type { Display } from '@spwn/extension';\n\n" + strings.Join(imports, "") +
		"\n/** Every display this build draws, by the name a tab gives; written by `make skeleton-generate` from the list of the program. */\n" +
		"export const displays: Record<string, Display> = { " + strings.Join(names, ", ") + " };\n"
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
	b.WriteString("\n## Configuration, setting, key: who owns what\n\nThree things hold a value and are kept apart, by name and by rule. A unit that wants one declares it in the concept that owns it, and a configuration key that takes the name of a setting or of a Machinefile key is refused, when the tree is judged and again when the program is composed.\n\n")
	b.WriteString("- **Configuration**: how the PROGRAM runs. Declared as a section by each unit, in its own folder; read once at the start by the one adapter of the engine, from the defaults, `configuration.yaml`, then the environment; handed to each unit as its own section and no other. Reference: `docs/reference/configuration.md`, generated.\n")
	b.WriteString("- **Setting**: a state of the owner's MACHINE, set, read and taken back by `setting`, in the core; it is a plugin of the store, never given by an extension, and the store declares theones that are data.\n")
	b.WriteString("- **Machinefile key**: what a machine SHOULD be, written in the Machinefile of a project; an extension gives one as a `Key`, whose plan the core shows and runs.\n")
	b.WriteString("\n" + skeleton.Split())
	b.WriteString("\n## When TypeScript needs a rule of the core\n\nThere are three answers, and none of them is a copy: a rule is never written in two languages.\n\n")
	b.WriteString("- **The rule stays in Go, and the document carries its result.** Whether a disk is nearly full is decided once, by `NearlyFull` in `extensions/storage/internal/domain/disk.go`; the check answers a finding, a sentence with its repair, and what draws it reads the sentence and computes no percentage.\n")
	b.WriteString("- **Pure presentation lives in a TypeScript primitive.** How a text is made safe to place in markup is `escaped`, in `core/extension/package/src/index.ts`: it exists in TypeScript alone, since nothing in Go draws; what every surface is drawn with comes the same way, in `ui/`.\n")
	b.WriteString("- **Shared values are generated.** The shape of what `storage.usage` answers is declared in `extensions/storage/contract/storage.go`, and `extensions/storage/display/contract.ts` is written from it by `make skeleton-generate`; the display imports it.\n")
	b.WriteString("\nA rule checks what can be checked. A type a generator writes for TypeScript is declared by hand nowhere else (\"a generated type has no twin written by hand\"); a contract and a domain in TypeScript do no I/O, and a display never fetches, so a document is the only thing TypeScript is handed.\n")
	b.WriteString("\n## What breaks if you cross a border\n\nEach message below is what the rule printed on a tree with that one thing wrong.\n")
	for _, fixture := range fixtures {
		if fixture.shown == "" {
			continue
		}
		files := sound()
		fixture.do(files)
		said := slices.DeleteFunc(judge(t, files)[fixture.rule], func(violation string) bool { return !strings.Contains(violation, fixture.says) })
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
	return "host: " + name + "\npurpose: 'It is " + name + ".'\nstatus: " + status + "\nlanguage: go\n"
}

func zone(name string, more ...string) string {
	return "zone: " + name + "\npurpose: 'It is " + name + ".'\n" + strings.Join(more, "")
}

func manifest(name string, more ...string) string {
	return "extension: " + name + "\nsummary: 'It is " + name + ".'\napi: 0\nstatus: living\n" + strings.Join(more, "")
}

const (
	accountsManifest = "grants: [run-on-machine, host-files]\nkinds: [sign-in]\ncalls: [accounts.list]\nkeys: [signins]\ntabs:\n    - {id: sign-ins, title: Sign-ins, display: signins, call: accounts.list}\n"
	accountsValue    = "package accounts\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts/internal/application\"\n\t_ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n)\n\nfunc Extension() {}\n"
	engineBrick      = "composes: true\nneeds: [core/machine/machine, core/machine/setting]\n"
	programBrick     = "hosts: [cli, window]\nneeds: [core/kernel/command, core/machine/engine, core/machine/machine, primitives/board]\n"
)

// value: the smallest tree that keeps every rule: each fixture below is this one with a single thing wrong.
func sound() map[string]string {
	return map[string]string{
		"go.mod":                         "module spwn.sh\n\ngo 1.27.3\n\nrequire go.yaml.in/yaml/v3 v3.0.5\n",
		"product.yaml":                   "product: spwn\nprogram: spwn\nzones: [core/kernel, core/extension, core/plugin, core/machine, core/agent, primitives, extensions, ui, store, apps]\nlaws: laws\nbeside: [docs]\nparts:\n    - {name: Machines, space: machine, state: running, home: [core/machine]}\n",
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

		"core/extension/README.md":              bordered("core/extension", "It is core/extension."),
		"core/extension/zone.yaml":              zone("core/extension", "imports: [core/kernel]\n", "api: true\n", "holds:\n    - host\n    - extensiontest\n    - package\n"),
		"core/extension/extension.go":           "package extension\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/extension/api.txt":                "api: 0\n",
		"core/extension/host/host.go":           "package host\n\nimport (\n\t_ \"go.yaml.in/yaml/v3\"\n\t_ \"spwn.sh/core/extension\"\n)\n",
		"core/extension/extensiontest/suite.go": "package extensiontest\n\nimport _ \"spwn.sh/core/extension\"\n",
		"core/extension/package/src/index.ts":   "export const api = 0;\n",

		"core/plugin/README.md": bordered("core/plugin", "It is core/plugin."),
		"core/plugin/zone.yaml": zone("core/plugin", "imports: [core/kernel]\n", "api: true\n"),
		"core/plugin/plugin.go": "package plugin\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/plugin/api.txt":   "api: 0\n",

		"core/machine/README.md":                                         bordered("core/machine", "It is core/machine."),
		"core/machine/zone.yaml":                                         zone("core/machine", "imports: [core/kernel, core/extension]\n"),
		"core/machine/machine/README.md":                                 bordered("machine", "It is machine."),
		"core/machine/machine/brick.yaml":                                brick("machine", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [machine.list]\n"),
		"core/machine/machine/contract/list.go":                          "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/machine/machine/composition.go":                            "package machine\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n",
		"core/machine/machine/standin/standin.go":                        "package standin\n\nimport _ \"os\"\n",
		"core/machine/image/README.md":                                   outlined("image", "It is image."),
		"core/machine/image/brick.yaml":                                  brick("image", "outline", "needs: [core/machine/machine]\n"),
		"core/machine/setting/README.md":                                 bordered("setting", "It is setting."),
		"core/machine/setting/brick.yaml":                                brick("setting", "living", "needs: [core/kernel/call, core/machine/machine]\n"),
		"core/machine/setting/contract/set.go":                           "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/machine/setting/internal/application/set.go":               "package application\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/core/machine/machine/contract\"\n\t_ \"spwn.sh/core/machine/setting/contract\"\n)\n",
		"core/machine/setting/composition.go":                            "package setting\n\nimport _ \"spwn.sh/core/machine/setting/internal/application\"\n",
		"core/machine/engine/README.md":                                  bordered("engine", "It is engine."),
		"core/machine/engine/brick.yaml":                                 brick("engine", "living", engineBrick),
		"core/machine/engine/composition.go":                             "package engine\n\nimport (\n\t_ \"spwn.sh/core/extension/host\"\n\t_ \"spwn.sh/core/machine/machine\"\n\t_ \"spwn.sh/core/machine/setting\"\n)\n",
		"core/machine/engine/internal/infrastructure/process/process.go": "package process\n\nimport (\n\t\"os\"\n\n\t_ \"go.yaml.in/yaml/v3\"\n)\n\nvar _, _ = os.LookupEnv(\"SPWN_ENGINE_HYPERVISOR\")\n",
		"core/machine/engine/specs/engine_test.go":                       "package specs_test\n\nimport (\n\t_ \"spwn.sh/core/machine/engine\"\n\t_ \"spwn.sh/core/machine/machine/standin\"\n\t_ \"spwn.sh/extensions/example\"\n)\n",

		"core/agent/README.md":                           bordered("core/agent", "It is core/agent."),
		"core/agent/zone.yaml":                           zone("core/agent", "imports: [core/kernel, core/extension, core/machine]\n"),
		"core/agent/agent/README.md":                     bordered("agent", "It is agent."),
		"core/agent/agent/brick.yaml":                    brick("agent", "living", "needs: [core/kernel/call, core/machine/machine]\n"),
		"core/agent/agent/contract/place.go":             "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/agent/agent/internal/application/place.go": "package application\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n",

		"primitives/README.md":                                       bordered("primitives", "It is primitives."),
		"primitives/zone.yaml":                                       zone("primitives", "imports: [core/kernel]\n", "standalone: true\n"),
		"primitives/flow/README.md":                                  outlined("flow", "It is flow."),
		"primitives/flow/brick.yaml":                                 brick("flow", "outline"),
		"primitives/board/README.md":                                 bordered("board", "It is board."),
		"primitives/board/brick.yaml":                                brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [board.post]\n"),
		"primitives/board/contract/post.go":                          "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"primitives/board/internal/domain/board.go":                  "package domain\n\nimport _ \"spwn.sh/primitives/board/contract\"\n",
		"primitives/board/internal/application/board.go":             "package application\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n",
		"primitives/board/internal/infrastructure/files/files.go":    "package files\n\nimport (\n\t_ \"os\"\n\t_ \"spwn.sh/primitives/board/internal/application\"\n)\n",
		"primitives/board/internal/infrastructure/fake/fake.go":      "package fake\n",
		"primitives/board/internal/infrastructure/fake/fake_test.go": "package fake_test\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n",
		"primitives/board/composition.go":                            "package board\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/files\"\n",
		"primitives/board/specs/board_test.go":                       "package specs_test\n\nimport (\n\t_ \"spwn.sh/primitives/board\"\n\t_ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n)\n",
		"primitives/board/display/contract.ts":                       "export interface Thread {}\n",
		"primitives/board/display/thread.ts":                         "import type { Thread } from './contract';\nimport { tone } from '../../../ui/theme/package/src/tone';\n",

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
		"extensions/accounts/internal/infrastructure/fake/fake.go":   "package fake\n",
		"extensions/accounts/specs/accounts_test.go":                 "package specs_test\n\nimport (\n\t_ \"spwn.sh/core/extension/extensiontest\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/extensions/accounts/internal/infrastructure/fake\"\n)\n",
		"extensions/accounts/display/contract.ts":                    "export interface SignIns {}\n",
		"extensions/accounts/display/signins.ts":                     "import { defineDisplay } from '@spwn/extension';\nimport type { SignIns } from './contract';\n",
		"extensions/accounts/store/sign-in/gh/entry.yaml":            "kind: sign-in\nname: gh\n",
		"extensions/awake/README.md":                                 outlined("awake", "It is awake."),
		"extensions/awake/extension.yaml":                            strings.Replace(manifest("awake", "keys: [awake]\n"), "living", "outline", 1),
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
		"store/plugins/timezone/entry.yaml": fmt.Sprintf("manifest: %d\nkind: plugin\nname: timezone\nsummary: 'The clock.'\nsettings:\n    - {name: timezone, effect: true}\n", plugin.API),
		"store/plugins/timezone/effect.go":  "package timezone\n\nimport _ \"spwn.sh/core/plugin\"\n",

		"apps/README.md":                             bordered("apps", "It is apps."),
		"apps/zone.yaml":                             zone("apps", "imports: [core/kernel, core/extension, core/machine, core/agent, primitives, extensions, ui, store]\n"),
		"apps/spwn/README.md":                        bordered("spwn", "It is spwn."),
		"apps/spwn/brick.yaml":                       brick("spwn", "living", programBrick),
		"apps/spwn/extensions.go":                    "package spwn\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/extensions/storage\"\n)\n",
		"apps/spwn/program.go":                       "package spwn\n\nimport (\n\t_ \"spwn.sh/core/machine/engine\"\n\t_ \"spwn.sh/primitives/board\"\n)\n",
		"apps/spwn/cli/main.go":                      "package main\n\nimport (\n\t_ \"spwn.sh/apps/spwn\"\n\t_ \"spwn.sh/core/kernel/command\"\n)\n",
		"apps/spwn/specs/story_test.go":              "package specs_test\n\nimport _ \"spwn.sh/core/machine/machine/standin\"\n\nconst story = \"accounts list dev\"\n",
		"apps/spwn/cli/README.md":                    bordered("cli", "It is cli."),
		"apps/spwn/cli/host.yaml":                    hostOf("cli", "living"),
		"apps/spwn/window/README.md":                 bordered("window", "It is window."),
		"apps/spwn/window/host.yaml":                 strings.Replace(hostOf("window", "living"), "language: go", "language: typescript", 1),
		"apps/spwn/window/vitest.config.ts":          "import { vitestConfig } from '@jterrazz/test/vitest';\n",
		"apps/spwn/window/src/window.ts":             "import type { Ask } from '@spwn/extension';\nimport { displays } from './displays.generated';\n",
		"apps/spwn/window/src/displays.generated.ts": "import { signins } from '../../../../extensions/accounts/display/signins';\n",
	}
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
	fsys := fstest.MapFS{}
	for name, content := range files {
		fsys[name] = &fstest.MapFile{Data: []byte(content)}
	}
	tree, err := skeleton.Load(fsys)
	if err != nil {
		t.Fatal(err)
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
	standalone   = "a primitive needs no brick"
	acyclic      = "no cycle of needs"
	nouns        = "one noun, one owner"
	contracts    = "a brick reaches another through its contract, and only if it needs it"
	layers       = "layers import leftward only"
	purity       = "a contract and a domain do no I/O"
	vocabulary   = "a contract, a domain and an application speak the vocabulary of the kernel"
	adapters     = "only the composition root names an adapter"
	imports      = "an extension imports the API, the standard library and itself"
	oneValue     = "an extension exports one value"
	world        = "an extension reaches the world through its grants"
	unnamed      = "only the list of a program names an extension"
	environment  = "only the adapter of the configuration reads the environment"
	configured   = "a configuration key is no setting and no key of a Machinefile"
	displayed    = "a display never fetches"
	hosts        = "a host holds no rule"
	scriptLayers = "TypeScript keeps the same layers"
	twins        = "a generated type has no twin written by hand"
	shelf        = "the store is entries, each declared"
	manifests    = "the document of a plugin is a manifest of the plugin API"
	packages     = "the code of a plugin imports the plugin API alone"
	features     = "an extension is a feature, never a thing a machine can have"
	nested       = "the store nests one way"
	worded       = "the tree says plugin"
	apart        = "the skeleton imports nothing it replaces"
	silent       = "the skeleton never points back"
	owners       = "the migration map gives every path one owner"
)

type fixture struct {
	rule   string
	breaks string
	do     func(files map[string]string)
	says   string
	// value: the title the crossing carries on the page of the borders; empty for a fixture the page leaves out.
	shown string
}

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
	{described, "a host with no declaration", func(f map[string]string) {
		delete(f, "apps/spwn/window/host.yaml")
	}, `apps/spwn/window/host.yaml: declares the host ""`, ""},
	{described, "a home decided by no one the rule knows", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] += "decided-by: someone\n"
	}, `core/machine/image/brick.yaml: decided-by "someone"`, ""},
	{described, "a kind of the shelf with no README", func(f map[string]string) {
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
		f["extensions/storage/standin/x.go"] = "package standin\n"
	}, "extensions/storage/standin: not a name of the anatomy", ""},
	{anatomy, "a second list in a program", func(f map[string]string) {
		f["apps/spwn/composition/more.go"] = "package composition\n"
	}, "apps/spwn/composition: not a name of the anatomy", ""},

	{emptiness, "code in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/contract/run.go"] = "package contract\n"
	}, "primitives/flow/contract/run.go: inside an outline, which holds its README and its declaration alone", "Code enters an outline"},
	{emptiness, "a brick declared living with no code", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "living")
	}, "primitives/flow: declared living, and holds no code", ""},
	{emptiness, "an outline of an extension that holds a layer", func(f map[string]string) {
		f["extensions/awake/internal/domain/guard.go"] = "package domain\n"
	}, "extensions/awake/internal/domain/guard.go: inside an outline", ""},
	{emptiness, "a host declared living with no code", func(f map[string]string) {
		delete(f, "apps/spwn/cli/main.go")
	}, "apps/spwn/cli: declared living, and holds no code", ""},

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
		f["core/machine/engine/composition.go"] = "package engine\n\nimport _ \"spwn.sh/extensions/example\"\n"
	}, "core/machine/engine/composition.go: imports extensions/example, and core/machine does not import extensions", ""},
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
	{nouns, "a call published under another unit's name", func(f map[string]string) {
		f["primitives/board/brick.yaml"] = brick("board", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [setting.post]\n")
	}, "primitives/board/brick.yaml: publishes the call setting.post, which is not named board.<verb>", ""},

	{contracts, "a brick that imports a neighbour's internal", func(f map[string]string) {
		f["core/agent/agent/internal/application/place.go"] = "package application\n\nimport _ \"spwn.sh/core/machine/machine/internal/application\"\n"
	}, "core/agent/agent/internal/application/place.go: imports core/machine/machine/internal/application: a brick reaches another through its contract alone", "A brick imports a neighbour's `internal`"},
	{contracts, "an import the declaration does not need", func(f map[string]string) {
		f["core/agent/agent/brick.yaml"] = brick("agent", "living", "needs: [core/kernel/call]\n")
	}, "core/agent/agent/internal/application/place.go: imports core/machine/machine, which core/agent/agent/brick.yaml does not need", ""},
	{contracts, "a brick that links another brick whole", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/core/machine/machine\"\n"
	}, "core/machine/setting/composition.go: imports the composition root of core/machine/machine", ""},
	{contracts, "code that is no proof and imports a stand-in", func(f map[string]string) {
		f["core/machine/setting/composition.go"] = "package setting\n\nimport _ \"spwn.sh/core/machine/machine/standin\"\n"
	}, "core/machine/setting/composition.go: imports core/machine/machine/standin, which stands in for the brick in proofs alone", ""},

	{layers, "a contract that imports its domain", func(f map[string]string) {
		f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n"
	}, "primitives/board/contract/post.go: imports internal/domain: a layer imports only the layers before it", ""},
	{layers, "a domain that imports a contract of the application", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"spwn.sh/primitives/board/internal/application/contract\"\n"
	}, "primitives/board/internal/domain/board.go: imports internal/application/contract: a layer imports only the layers before it", ""},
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
		f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n"
	}, "primitives/board/internal/infrastructure/files/files.go: imports internal/infrastructure/fake", ""},
	{adapters, "the value of an extension that links its fake", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = strings.Replace(accountsValue, "infrastructure/local", "infrastructure/fake", 1)
	}, "extensions/accounts/extension.go: imports internal/infrastructure/fake: the fake is linked by proofs alone", ""},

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
		f["extensions/accounts/extension.go"] = "package accounts\n\nimport _ \"spwn.sh/core/extension/host\"\n\nfunc Extension() {}\n"
	}, "extensions/accounts/extension.go: imports spwn.sh/core/extension/host: an extension imports the API", ""},
	{imports, "an extension that imports a library", func(f map[string]string) {
		f["extensions/accounts/internal/domain/signin.go"] = "package domain\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
	}, "extensions/accounts/internal/domain/signin.go: imports go.yaml.in/yaml/v3: an extension imports the API", ""},
	{imports, "code of an extension that is no proof and imports the suite", func(f map[string]string) {
		f["extensions/accounts/extension.go"] = "package accounts\n\nimport _ \"spwn.sh/core/extension/extensiontest\"\n\nfunc Extension() {}\n"
	}, "extensions/accounts/extension.go: imports spwn.sh/core/extension/extensiontest: an extension imports the API", ""},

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
		f["apps/spwn/window/src/window.ts"] += "if (tab.display === 'signins') {}\n"
	}, `apps/spwn/window/src/window.ts: says "signins", a name extensions/accounts gives`, "The window names a display"},
	{unnamed, "a README of the core that names a tab", func(f map[string]string) {
		f["core/machine/machine/README.md"] += "\nIt shows sign-ins first.\n"
	}, `core/machine/machine/README.md: says "sign-ins", a name extensions/accounts gives`, ""},
	{unnamed, "a second file of a program that names an extension", func(f map[string]string) {
		f["apps/spwn/program.go"] += "\nconst first = \"storage\"\n"
	}, `apps/spwn/program.go: says "storage", a name extensions/storage gives`, ""},
	{unnamed, "a primitive that names an extension", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "// storage\n"
	}, `primitives/board/display/thread.ts: says "storage", a name extensions/storage gives`, ""},

	{environment, "the application of an extension that reads a variable", func(f map[string]string) {
		f["extensions/accounts/internal/application/signins.go"] += "\nvar endpoint = os.Getenv(\"ACCOUNTS_ENDPOINT\")\n"
	}, "extensions/accounts/internal/application/signins.go: says os.Getenv: only core/machine/engine/internal/infrastructure/process reads the environment", "A unit reads a variable of the environment"},
	{environment, "a brick of the core that reads a variable", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar binary, _ = os.LookupEnv(\"TART\")\n"
	}, "core/machine/machine/composition.go: says os.LookupEnv", ""},
	{environment, "a host that reads its own environment", func(f map[string]string) {
		f["apps/spwn/window/src/window.ts"] += "const address = process.env.SPWN_ADDRESS;\n"
	}, "apps/spwn/window/src/window.ts: says process.env", ""},
	{environment, "a display that reads the environment of its bundle", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "const mode = import.meta.env.MODE;\n"
	}, "primitives/board/display/thread.ts: says import.meta.env", ""},

	{configured, "a configuration key named like a key of a Machinefile", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "configuration: [signins]\n"
	}, "extensions/accounts/extension.yaml: the configuration key signins has the name of the Machinefile key of extensions/accounts", "A configuration key takes the name of a Machinefile key"},
	{configured, "a configuration key named like a setting of the store", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "configuration: [timezone]\n"
	}, "extensions/accounts/extension.yaml: the configuration key timezone has the name of the setting timezone of store/plugins/timezone", ""},

	{displayed, "a display that calls the engine", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "await fetch('/accounts');\n"
	}, "extensions/accounts/display/signins.ts: says fetch: a display never fetches", "A display fetches"},
	{displayed, "a display that imports a host", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "import { displays } from '../../../apps/spwn/window/src/displays.generated';\n"
	}, "primitives/board/display/thread.ts: imports apps/spwn/window/src/displays.generated: a display imports its own files", ""},
	{displayed, "a display that imports a library", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "import { z } from 'zod';\n"
	}, "extensions/accounts/display/signins.ts: imports zod: a display imports its own files", ""},

	{hosts, "the window that imports a domain", func(f map[string]string) {
		f["apps/spwn/window/src/window.ts"] += "import { rule } from '../../../../primitives/spec/package/src/internal/domain/rule';\n"
	}, "apps/spwn/window/src/window.ts: imports primitives/spec/package/src/internal/domain/rule: a host holds no rule", ""},
	{hosts, "the window that imports a library", func(f map[string]string) {
		f["apps/spwn/window/src/window.ts"] += "import { z } from 'zod';\n"
	}, "apps/spwn/window/src/window.ts: imports zod: a host holds no rule", ""},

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
		f["apps/spwn/window/src/window.ts"] += "export type Thread = { messages: string[] };\n"
	}, "apps/spwn/window/src/window.ts: declares Thread, which primitives/board/display/contract.ts is handed generated from Go", ""},

	{shelf, "an entry with no manifest", func(f map[string]string) {
		delete(f, "store/plugins/timezone/entry.yaml")
		f["store/plugins/timezone/notes.md"] = "soon\n"
	}, "store/plugins/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{shelf, "an entry shelved under another kind", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "kind: kit\nname: timezone\n"
	}, "store/plugins/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{shelf, "an entry an extension ships under another name", func(f map[string]string) {
		f["extensions/accounts/store/sign-in/gh/entry.yaml"] = "kind: sign-in\nname: github\n"
	}, "extensions/accounts/store/sign-in/gh: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{shelf, "an extension that ships entries of a kind it does not declare", func(f map[string]string) {
		f["extensions/accounts/store/setting/timezone/entry.yaml"] = "kind: setting\nname: timezone\n"
	}, "extensions/accounts/store/setting: an extension ships entries of the kinds it declares alone", ""},

	{manifests, "a manifest with a key the plugin API does not have", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "colour: blue\n"
	}, "store/plugins/timezone/entry.yaml: not a manifest of the plugin API (core/plugin): yaml: unmarshal errors: line 7: field colour not found in type plugin.Manifest", "A manifest holds a key its API does not have"},
	{manifests, "a manifest written for another number of the API", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = strings.Replace(f["store/plugins/timezone/entry.yaml"], "manifest: ", "manifest: 7", 1)
	}, "store/plugins/timezone/entry.yaml: not a manifest of the plugin API (core/plugin): it says `manifest: 7", ""},
	{manifests, "a manifest with no number", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] = "kind: plugin\nname: timezone\nsummary: 'The clock.'\nsettings:\n    - {name: timezone, effect: true}\n"
	}, "store/plugins/timezone/entry.yaml: not a manifest of the plugin API (core/plugin): it says `manifest: 0`", ""},
	{manifests, "a method that installs an app two ways", func(f map[string]string) {
		f["store/plugins/timezone/entry.yaml"] += "app:\n    methods:\n        - {os: macos, cask: clock, bun: clock}\n"
	}, "store/plugins/timezone/entry.yaml: not a manifest of the plugin API (core/plugin): the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask bun script path]", "A method installs an app two ways"},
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
	{owners, "a path that goes to a host of the program", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `apps/spwn/menubar` | |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports/x.go goes to apps/spwn/menubar, which is no brick", ""},

	{placed, "an old unit with no row", func(f map[string]string) {
		f["__legacy__/packages/world/x.go"] = "package world\n"
	}, "__legacy__/MIGRATION.md: __legacy__/packages has no row", "An old unit has no home"},
	{placed, "an old folder with a row for one half of it", func(f map[string]string) {
		f["__legacy__/apps/gate/main.go"] = "package main\n"
	}, "__legacy__/MIGRATION.md: __legacy__/apps/gate has no row", ""},
}

// invariant: every rule bites: one wrong thing in the sound tree is refused, by the rule that owns it, in its words.
func TestEveryRuleBites(t *testing.T) {
	bitten := map[string]bool{}
	for _, fixture := range fixtures {
		files := sound()
		fixture.do(files)
		verdict := judge(t, files)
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
