package skeleton_test

import (
	"flag"
	"fmt"
	"os"
	"path"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/apps/spwn"
	"spwn.sh/core/extension"
	"spwn.sh/core/extension/host"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/generator"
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
	surface, err := skeleton.Surface(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	committed, _ := os.ReadFile(root + "/core/extension/api.txt")
	if err := skeleton.Raised(string(committed), surface, extension.API); err != nil {
		t.Fatal(err)
	}
	fresh(t, "core/extension/api.txt", skeleton.Report(surface, extension.API))
	fresh(t, tree.Product.Laws+"/borders.md", page(t, tree))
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
	slices.Sort(imports)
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
		if err := skeleton.Raised(committed, c.surface, c.api); (err != nil) != c.refused {
			t.Errorf("%s: got %v", c.does, err)
		}
	}
	if err := skeleton.Raised("", "func Bind()\n", 0); err != nil {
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
	b.WriteString("- **Setting**: a state of the owner's MACHINE, set, read and taken back by `setting`, in the core; an extension gives one as a `Setting`, and the store declares the ones that are data.\n")
	b.WriteString("- **Machinefile key**: what a machine SHOULD be, written in the Machinefile of a project; an extension gives one as a `Key`, whose plan the core shows and runs.\n")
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

func brick(name, state string, more ...string) string {
	return "brick: " + name + "\npurpose: 'It is " + name + ".'\nstate: " + state + "\nlanguage: go\n" + strings.Join(more, "")
}

func zone(name string, more ...string) string {
	return "zone: " + name + "\npurpose: 'It is " + name + ".'\n" + strings.Join(more, "")
}

func manifest(name string, more ...string) string {
	return "extension: " + name + "\nsummary: 'It is " + name + ".'\napi: 0\n" + strings.Join(more, "")
}

const (
	accountsManifest = "grants: [run-on-machine, host-files]\nkinds: [sign-in]\ncalls: [accounts.list]\nkeys: [signins]\ntabs:\n    - {id: sign-ins, title: Sign-ins, display: signins, call: accounts.list}\n"
	accountsValue    = "package accounts\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts/internal/application\"\n\t_ \"spwn.sh/extensions/accounts/internal/infrastructure/local\"\n)\n\nfunc Extension() {}\n"
	engineBrick      = "composes: true\nneeds: [core/machine/machine, core/machine/setting]\n"
	programBrick     = "programs: [spwn]\nneeds: [core/kernel/command, core/machine/engine, core/machine/machine, primitives/board]\n"
)

// value: the smallest tree that keeps every rule: each fixture below is this one with a single thing wrong.
func sound() map[string]string {
	return map[string]string{
		"go.mod":                         "module spwn.sh\n\ngo 1.27.3\n\nrequire go.yaml.in/yaml/v3 v3.0.5\n",
		"product.yaml":                   "product: spwn\nprogram: spwn\nzones: [core/kernel, core/extension, core/machine, core/agent, primitives, extensions, ui, store, apps]\nlaws: laws\nparts:\n    - {name: Machines, space: machine, state: running, home: [core/machine]}\n",
		"studio.config.ts":               "export default { roots: { __legacy__: 'set aside' } };\n",
		"README.md":                      "# spwn\n",
		"docs/README.md":                 "# The manual\n",
		"__legacy__/MIGRATION.md":        "| Path | Destination |\n| --- | --- |\n| `__legacy__/machines` | `core/machine/machine` |\n| `__legacy__/ports` | `extensions/ports` |\n| `__legacy__/apps/cli` | `deleted` |\n",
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
		"core/extension/zone.yaml":              zone("core/extension", "imports: [core/kernel]\n", "api: true\n", "holds: [host, extensiontest, package]\n"),
		"core/extension/extension.go":           "package extension\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/extension/api.txt":                "api: 0\n",
		"core/extension/host/host.go":           "package host\n\nimport (\n\t_ \"go.yaml.in/yaml/v3\"\n\t_ \"spwn.sh/core/extension\"\n)\n",
		"core/extension/extensiontest/suite.go": "package extensiontest\n\nimport _ \"spwn.sh/core/extension\"\n",
		"core/extension/package/src/index.ts":   "export const api = 0;\n",

		"core/machine/README.md":                                         bordered("core/machine", "It is core/machine."),
		"core/machine/zone.yaml":                                         zone("core/machine", "imports: [core/kernel, core/extension]\n"),
		"core/machine/machine/README.md":                                 bordered("machine", "It is machine."),
		"core/machine/machine/brick.yaml":                                brick("machine", "living", "needs: [core/kernel/call]\n", "publishes:\n    calls: [machine.list]\n"),
		"core/machine/machine/contract/list.go":                          "package contract\n\nimport _ \"spwn.sh/core/kernel/call\"\n",
		"core/machine/machine/composition.go":                            "package machine\n\nimport _ \"spwn.sh/core/machine/machine/contract\"\n",
		"core/machine/machine/standin/standin.go":                        "package standin\n\nimport _ \"os\"\n",
		"core/machine/image/README.md":                                   readme("image", "It is image."),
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
		"primitives/flow/README.md":                                  readme("flow", "It is flow.") + "\n## Never\n\n- A board: `board`.\n",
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
		"primitives/board/web/vitest.config.ts":                      "import { vitestConfig } from '@jterrazz/test/vitest';\n",
		"primitives/board/web/src/main.ts":                           "import { thread } from '../../display/thread';\nimport { ask } from './ask';\n",
		"primitives/board/web/src/ask.ts":                            "import { execFileSync } from 'node:child_process';\nexport const ask = () => fetch('/board');\n",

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
		"extensions/storage/README.md":                               bordered("storage", "It is storage."),
		"extensions/storage/extension.yaml":                          manifest("storage"),
		"extensions/storage/extension.go":                            "package storage\n\nimport _ \"spwn.sh/core/extension\"\n\nfunc Extension() {}\n",

		"ui/README.md":                      bordered("ui", "It is ui."),
		"ui/zone.yaml":                      zone("ui"),
		"ui/theme/README.md":                bordered("theme", "It is theme."),
		"ui/theme/brick.yaml":               strings.Replace(brick("theme", "living"), "language: go", "language: typescript", 1),
		"ui/theme/package/src/tone.ts":      "export const tone = 'calm';\n",
		"store/README.md":                   bordered("store", "It is store."),
		"store/zone.yaml":                   zone("store", "kinds: [setting]\n"),
		"store/setting/timezone/entry.yaml": "kind: setting\nname: timezone\n",

		"apps/README.md":                             bordered("apps", "It is apps."),
		"apps/zone.yaml":                             zone("apps", "imports: [core/kernel, core/extension, core/machine, core/agent, primitives, extensions, ui, store]\n"),
		"apps/spwn/README.md":                        bordered("spwn", "It is spwn."),
		"apps/spwn/brick.yaml":                       brick("spwn", "living", programBrick),
		"apps/spwn/extensions.go":                    "package spwn\n\nimport (\n\t_ \"spwn.sh/core/extension\"\n\t_ \"spwn.sh/extensions/accounts\"\n\t_ \"spwn.sh/extensions/storage\"\n)\n",
		"apps/spwn/program.go":                       "package spwn\n\nimport (\n\t_ \"spwn.sh/core/machine/engine\"\n\t_ \"spwn.sh/primitives/board\"\n)\n",
		"apps/spwn/cli/main.go":                "package main\n\nimport (\n\t_ \"spwn.sh/apps/spwn\"\n\t_ \"spwn.sh/core/kernel/command\"\n)\n",
		"apps/spwn/specs/story_test.go":              "package specs_test\n\nimport _ \"spwn.sh/core/machine/machine/standin\"\n\nconst story = \"accounts list dev\"\n",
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
	emptiness    = "an empty brick is empty, a live brick holds code"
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
	shelf        = "the store is entries, each declared"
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
	{described, "an empty brick whose README carries a plan", func(f map[string]string) {
		f["core/machine/image/README.md"] += "\nAnd a plan.\n"
	}, "core/machine/image/README.md: says more than its purpose and what it never does", ""},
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
	}, `primitives/flow/brick.yaml: state "soon"`, ""},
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
		f["extensions/storage/web/src/x.ts"] = "export const x = 1;\n"
	}, "extensions/storage/web: not a name of the anatomy", ""},
	{anatomy, "a second list in a program", func(f map[string]string) {
		f["apps/spwn/composition/more.go"] = "package composition\n"
	}, "apps/spwn/composition: not a name of the anatomy", ""},

	{emptiness, "code in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/contract/run.go"] = "package contract\n"
	}, "primitives/flow/contract/run.go: inside a brick declared empty", ""},
	{emptiness, "a brick declared live with no code", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "living")
	}, "primitives/flow: declared live, and holds no code", ""},
	{emptiness, "an empty brick that already publishes", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "outline", "publishes:\n    calls: [flow.run]\n")
	}, "primitives/flow/brick.yaml: an empty brick publishes nothing yet", ""},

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
	{layers, "a domain that imports a port", func(f map[string]string) {
		f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"spwn.sh/primitives/board/internal/application/ports\"\n"
	}, "primitives/board/internal/domain/board.go: imports internal/application/ports: a layer imports only the layers before it", ""},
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
	{configured, "a configuration key named like a setting of another extension", func(f map[string]string) {
		f["extensions/storage/extension.yaml"] += "settings: [reserve]\n"
		f["extensions/accounts/extension.yaml"] += "configuration: [reserve]\n"
	}, "extensions/accounts/extension.yaml: the configuration key reserve has the name of the setting of extensions/storage", ""},

	{displayed, "a display that calls the engine", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "await fetch('/accounts');\n"
	}, "extensions/accounts/display/signins.ts: says fetch: a display never fetches", "A display fetches"},
	{displayed, "a display that imports a host", func(f map[string]string) {
		f["primitives/board/display/thread.ts"] += "import { ask } from '../web/src/ask';\n"
	}, "primitives/board/display/thread.ts: imports primitives/board/web/src/ask: a display imports its own files", ""},
	{displayed, "a display that imports a library", func(f map[string]string) {
		f["extensions/accounts/display/signins.ts"] += "import { z } from 'zod';\n"
	}, "extensions/accounts/display/signins.ts: imports zod: a display imports its own files", ""},

	{hosts, "the window that imports a domain", func(f map[string]string) {
		f["apps/spwn/window/src/window.ts"] += "import { rule } from '../../../../primitives/spec/package/src/internal/domain/rule';\n"
	}, "apps/spwn/window/src/window.ts: imports primitives/spec/package/src/internal/domain/rule: a host holds no rule", ""},
	{hosts, "a page that imports a library", func(f map[string]string) {
		f["primitives/board/web/src/main.ts"] += "import { z } from 'zod';\n"
	}, "primitives/board/web/src/main.ts: imports zod: a host holds no rule", ""},

	{scriptLayers, "a TypeScript contract that imports its domain", func(f map[string]string) {
		f["primitives/spec/package/src/contract/finding.ts"] = "import { rule } from '../internal/domain/rule';\n"
	}, "primitives/spec/package/src/contract/finding.ts: imports internal/domain: a layer imports only the layers before it", ""},
	{scriptLayers, "a TypeScript domain that reads a file", func(f map[string]string) {
		f["primitives/spec/package/src/internal/domain/rule.ts"] += "import { readFileSync } from 'node:fs';\n"
	}, "primitives/spec/package/src/internal/domain/rule.ts: imports node:fs: a contract and a domain do no I/O", ""},
	{scriptLayers, "TypeScript code outside every layer", func(f map[string]string) {
		f["primitives/spec/package/src/helpers/x.ts"] = "export const x = 1;\n"
	}, "primitives/spec/package/src/helpers/x.ts: in no layer of the brick", ""},

	{shelf, "an entry with no manifest", func(f map[string]string) {
		delete(f, "store/setting/timezone/entry.yaml")
		f["store/setting/timezone/notes.md"] = "soon\n"
	}, "store/setting/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{shelf, "an entry shelved under another kind", func(f map[string]string) {
		f["store/setting/timezone/entry.yaml"] = "kind: kit\nname: timezone\n"
	}, "store/setting/timezone: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{shelf, "an entry an extension ships under another name", func(f map[string]string) {
		f["extensions/accounts/store/sign-in/gh/entry.yaml"] = "kind: sign-in\nname: github\n"
	}, "extensions/accounts/store/sign-in/gh: an entry is a folder with an entry.yaml that declares its own kind and name", ""},
	{shelf, "an extension that ships entries of a kind it does not declare", func(f map[string]string) {
		f["extensions/accounts/store/setting/timezone/entry.yaml"] = "kind: setting\nname: timezone\n"
	}, "extensions/accounts/store/setting: an extension ships entries of the kinds it declares alone", ""},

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
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/tunnels` | `deleted` |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/tunnels does not exist", ""},
	{owners, "a path with two owners", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports` | `deleted` |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports is listed twice", ""},
	{owners, "a path that is the skeleton", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `primitives/board/contract` | `deleted` |\n"
	}, "__legacy__/MIGRATION.md: primitives/board/contract is not a path outside the skeleton", ""},
	{owners, "a path that leaves the repository", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `../elsewhere` | `deleted` |\n"
	}, "__legacy__/MIGRATION.md: ../elsewhere is not a path outside the skeleton", ""},
	{owners, "a destination that is no brick", func(f map[string]string) {
		f["__legacy__/MIGRATION.md"] += "| `__legacy__/ports/x.go` | `core/machine/tunnels` |\n"
	}, "__legacy__/MIGRATION.md: __legacy__/ports/x.go goes to core/machine/tunnels, which is no brick", ""},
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
