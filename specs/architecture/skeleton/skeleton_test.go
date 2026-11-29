package skeleton_test

import (
	"flag"
	"maps"
	"os"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"spwn.sh/apps/spwn/composition"
	"spwn.sh/core/call"
	"spwn.sh/core/generator"
	"spwn.sh/specs/architecture/skeleton"
)

var update = flag.Bool("update", false, "rewrite every generated skill")

const root = "../../.."

var laws = map[string]func(skeleton.Tree) []string{
	"shape":   skeleton.Tree.Shape,
	"empty":   skeleton.Tree.Empty,
	"borders": skeleton.Tree.Borders,
	"apart":   skeleton.Tree.Apart,
	"owners":  skeleton.Tree.Owners,
	"layout":  skeleton.Tree.Layout,
}

func TestTheRepositoryKeepsEveryLaw(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range slices.Sorted(maps.Keys(laws)) {
		for _, violation := range laws[name](tree) {
			t.Errorf("%s: %s", name, violation)
		}
	}
}

// invariant: a brick the program composes carries the skill its declarations generate, byte for byte.
func TestTheSkillOfEveryComposedBrickIsFresh(t *testing.T) {
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	calls := map[string][]call.Meta{}
	for _, handler := range composition.Calls() {
		meta := handler.Meta()
		calls[meta.Brick()] = append(calls[meta.Brick()], meta)
	}
	for _, brick := range tree.Bricks {
		metas, composed := calls[brick.Name]
		if !composed {
			continue
		}
		delete(calls, brick.Name)
		file := root + "/" + brick.Path + "/skill/SKILL.md"
		want := generator.Skill(composition.Program, brick.Name, brick.Purpose, metas)
		if *update {
			if err := os.MkdirAll(root+"/"+brick.Path+"/skill", 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(file, []byte(want), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		if got, _ := os.ReadFile(file); string(got) != want {
			t.Errorf("%s/skill/SKILL.md is not what its declarations generate: run `make skeleton-generate`", brick.Path)
		}
	}
	for name := range calls {
		t.Errorf("the program composes calls of %q, which is no brick", name)
	}
}

func readme(title, purpose string) string { return "# " + title + "\n\n" + purpose + "\n" }

func brick(name, state string, more ...string) string {
	return "brick: " + name + "\npurpose: 'It is " + name + ".'\nstate: " + state + "\nlanguage: go\n" + strings.Join(more, "")
}

func zone(name string, more ...string) string {
	return "zone: " + name + "\npurpose: 'It is " + name + ".'\n" + strings.Join(more, "")
}

// value: the smallest tree that keeps every law: each fixture below is this one with a single thing broken.
func sound() map[string]string {
	return map[string]string{
		"go.mod":               "module spwn.sh\n\ngo 1.27.3\n\nrequire go.yaml.in/yaml/v3 v3.0.5\n",
		"product.yaml":         "product: spwn\nprogram: spwn\nzones: [core, primitives, spaces/machine, apps]\nlaws: laws\nlegacy: __legacy__\nparts:\n    - {name: Machines, space: machine, state: running, home: [spaces/machine]}\n",
		"__legacy__/README.md": "later\n",
		"laws/README.md":       "the laws\n",
		"laws/tree.go":         "package laws\n\nimport (\n\t_ \"go.yaml.in/yaml/v3\"\n\t_ \"spwn.sh/core/call\"\n)\n",
		"old/machines/x.go":    "package machines\n",
		"old/ports/x.go":       "package ports\n",

		"core/README.md":          readme("core", "It is core."),
		"core/zone.yaml":          zone("core"),
		"core/call/README.md":     readme("call", "It is call."),
		"core/call/brick.yaml":    brick("call", "live", "ring: vocabulary\n"),
		"core/call/call.go":       "package call\n",
		"core/command/README.md":  readme("command", "It is command."),
		"core/command/brick.yaml": brick("command", "live", "ring: machinery\n", "needs: [core/call]\n"),
		"core/command/command.go": "package command\n\nimport _ \"spwn.sh/core/call\"\n",

		"primitives/README.md":                                       readme("primitives", "It is primitives."),
		"primitives/zone.yaml":                                       zone("primitives", "imports: [core]\n", "standalone: true\n"),
		"primitives/flow/README.md":                                  readme("flow", "It is flow."),
		"primitives/flow/brick.yaml":                                 brick("flow", "empty"),
		"primitives/board/README.md":                                 readme("board", "It is board.") + "\nMore is said of a live brick.\n",
		"primitives/board/brick.yaml":                                brick("board", "live", "needs: [core/call]\n"),
		"primitives/board/contract/post.go":                          "package contract\n\nimport _ \"spwn.sh/core/call\"\n",
		"primitives/board/internal/domain/board.go":                  "package domain\n\nimport _ \"spwn.sh/primitives/board/contract\"\n",
		"primitives/board/internal/application/board.go":             "package application\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n",
		"primitives/board/internal/infrastructure/files/files.go":    "package files\n\nimport (\n\t_ \"os\"\n\t_ \"spwn.sh/primitives/board/internal/application\"\n)\n",
		"primitives/board/internal/infrastructure/fake/fake.go":      "package fake\n",
		"primitives/board/internal/infrastructure/fake/fake_test.go": "package fake_test\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n",
		"primitives/board/composition.go":                            "package board\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/files\"\n",
		"primitives/board/specs/board_test.go":                       "package specs_test\n\nimport (\n\t_ \"spwn.sh/primitives/board\"\n\t_ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n)\n",

		"spaces/machine/README.md":           readme("spaces/machine", "It is spaces/machine."),
		"spaces/machine/zone.yaml":           zone("spaces/machine", "imports: [core, primitives]\n"),
		"spaces/machine/machines/README.md":  readme("machines", "It is machines."),
		"spaces/machine/machines/brick.yaml": brick("machines", "empty", "needs: [primitives/board]\n", "today: [old/machines]\n"),
		"spaces/machine/ports/README.md":     readme("ports", "It is ports."),
		"spaces/machine/ports/brick.yaml":    brick("ports", "empty", "needs: [spaces/machine/machines]\n", "today: [old/ports]\n"),

		"apps/README.md":              readme("apps", "It is apps."),
		"apps/zone.yaml":              zone("apps", "imports: [core, primitives, spaces/machine]\n", "beside: [cli]\n"),
		"apps/cli/main.go":            "package main\n\nimport _ \"spwn.sh/packages/world\"\n",
		"apps/spwn/README.md":         readme("spwn", "It is spwn.") + "\nIt lists bricks.\n",
		"apps/spwn/brick.yaml":        brick("spwn", "live", "programs: [spwn-next]\n", "needs: [primitives/board, core/command]\n"),
		"apps/spwn/composition/c.go":  "package composition\n\nimport _ \"spwn.sh/primitives/board\"\n",
		"apps/spwn/spwn-next/main.go": "package main\n\nimport (\n\t_ \"spwn.sh/apps/spwn/composition\"\n\t_ \"spwn.sh/core/command\"\n)\n",
	}
}

func TestTheSoundFixtureKeepsEveryLaw(t *testing.T) {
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
	for name, law := range laws {
		verdict[name] = law(tree)
	}
	return verdict
}

// invariant: every law bites: one broken thing in the sound tree is refused, by the law that owns it, in its words.
func TestEveryLawBites(t *testing.T) {
	fixtures := []struct {
		law    string
		breaks string
		do     func(files map[string]string)
		says   string
	}{
		{"shape", "a README of two sentences", func(f map[string]string) {
			f["primitives/flow/brick.yaml"] = strings.Replace(f["primitives/flow/brick.yaml"], "It is flow.", "It is flow. It grows.", 1)
			f["primitives/flow/README.md"] = readme("flow", "It is flow. It grows.")
		}, "primitives/flow: its purpose is not one sentence"},
		{"shape", "a README that says something else than the declaration", func(f map[string]string) {
			f["primitives/flow/README.md"] = readme("flow", "It is something else.")
		}, "primitives/flow/README.md: is not its title and its purpose, word for word"},
		{"shape", "an empty brick whose README says more", func(f map[string]string) {
			f["primitives/flow/README.md"] += "\nAnd a plan.\n"
		}, "primitives/flow/README.md: is not its title and its purpose, word for word"},
		{"shape", "a zone with no README", func(f map[string]string) {
			delete(f, "core/README.md")
		}, "core/README.md: is not its title and its purpose, word for word"},
		{"shape", "a name the anatomy does not know", func(f map[string]string) {
			f["primitives/board/helpers/x.go"] = "package helpers\n"
		}, "primitives/board/helpers: not a name of the anatomy"},
		{"shape", "a folder of internal that is no layer", func(f map[string]string) {
			f["primitives/board/internal/utils/x.go"] = "package utils\n"
		}, "primitives/board/internal/utils: not a layer"},
		{"shape", "a folder of a zone that is no brick", func(f map[string]string) {
			f["primitives/notes/x.md"] = "notes\n"
		}, "primitives/notes: neither a brick nor a name its zone declares"},
		{"shape", "a folder among the spaces that is no zone", func(f map[string]string) {
			f["spaces/shared/x.md"] = "shared\n"
		}, "spaces/shared: sits among zones and is not one"},
		{"shape", "a state outside the closed list", func(f map[string]string) {
			f["primitives/flow/brick.yaml"] = brick("flow", "soon")
		}, `primitives/flow/brick.yaml: state "soon"`},
		{"shape", "a brick of core with no ring", func(f map[string]string) {
			f["core/call/brick.yaml"] = brick("call", "live")
		}, "core/call/brick.yaml: a brick of core, and only one, declares its ring"},
		{"shape", "code placed under the legacy folder before the window", func(f map[string]string) {
			f["__legacy__/machines/x.go"] = "package machines\n"
		}, "__legacy__: holds a README and nothing else"},
		{"shape", "a part that lives nowhere", func(f map[string]string) {
			f["product.yaml"] = strings.Replace(f["product.yaml"], "home: [spaces/machine]", "home: [spaces/moon]", 1)
		}, "the part Machines lives in spaces/moon"},

		{"empty", "code in a brick declared empty", func(f map[string]string) {
			f["primitives/flow/contract/run.go"] = "package contract\n"
		}, "primitives/flow/contract/run.go: inside a brick declared empty"},
		{"empty", "a brick declared live with no code", func(f map[string]string) {
			f["primitives/flow/brick.yaml"] = brick("flow", "live")
		}, "primitives/flow: declared live, and holds no code"},

		{"borders", "a primitive that needs a primitive", func(f map[string]string) {
			f["primitives/flow/brick.yaml"] = brick("flow", "empty", "needs: [primitives/board]\n")
		}, "primitives/flow: needs primitives/board, and a brick of primitives needs no brick of it"},
		{"borders", "a need against the zone order", func(f map[string]string) {
			f["primitives/flow/brick.yaml"] = brick("flow", "empty", "needs: [spaces/machine/machines]\n")
		}, "primitives/flow: needs spaces/machine/machines, of a zone that primitives does not import"},
		{"borders", "a need that names no brick", func(f map[string]string) {
			f["spaces/machine/ports/brick.yaml"] = brick("ports", "empty", "needs: [spaces/machine/tunnels]\n", "today: [old/ports]\n")
		}, "spaces/machine/ports: needs spaces/machine/tunnels, which is no other brick"},
		{"borders", "a cycle of needs", func(f map[string]string) {
			f["spaces/machine/machines/brick.yaml"] = brick("machines", "empty", "needs: [spaces/machine/ports]\n", "today: [old/machines]\n")
		}, "a cycle of needs: spaces/machine/machines -> spaces/machine/ports -> spaces/machine/machines"},
		{"borders", "an import the declaration does not need", func(f map[string]string) {
			f["apps/spwn/brick.yaml"] = brick("spwn", "live", "programs: [spwn-next]\n", "needs: [core/command]\n")
		}, "apps/spwn/composition/c.go: imports primitives/board, which apps/spwn/brick.yaml does not need"},
		{"borders", "two bricks of one name", func(f map[string]string) {
			f["spaces/machine/board/README.md"] = readme("board", "It is board.")
			f["spaces/machine/board/brick.yaml"] = brick("board", "empty")
		}, "spaces/machine/board: primitives/board already has that name"},
		{"borders", "a zone that imports no zone", func(f map[string]string) {
			f["primitives/zone.yaml"] = zone("primitives", "imports: [kernel]\n", "standalone: true\n")
		}, "primitives/zone.yaml: imports kernel, which is no other zone"},

		{"apart", "an import of today's packages", func(f map[string]string) {
			f["core/call/call.go"] = "package call\n\nimport _ \"spwn.sh/packages/platform\"\n"
		}, "core/call/call.go: imports spwn.sh/packages/platform, which is not the skeleton"},
		{"apart", "an import of the code beside a zone", func(f map[string]string) {
			f["core/call/call.go"] = "package call\n\nimport _ \"spwn.sh/apps/cli\"\n"
		}, "core/call/call.go: imports spwn.sh/apps/cli, which is not the skeleton"},
		{"apart", "an import of the engine", func(f map[string]string) {
			f["core/call/call.go"] = "package call\n\nimport _ \"github.com/jterrazz/studio-station/apps/engine/core/call\"\n"
		}, "core/call/call.go: imports github.com/jterrazz/studio-station/apps/engine/core/call, a library the skeleton does not list for it"},
		{"apart", "a listed library in a zone that may not import it", func(f map[string]string) {
			f["core/call/call.go"] = "package call\n\nimport _ \"go.yaml.in/yaml/v3\"\n"
		}, "core/call/call.go: imports go.yaml.in/yaml/v3, a library the skeleton does not list for it"},
		{"apart", "a module that replaces a path with today's tree", func(f map[string]string) {
			f["go.mod"] += "\nreplace spwn.sh/packages/platform => ./packages/platform\n"
		}, "go.mod: replace spwn.sh/packages/platform => ./packages/platform"},
		{"apart", "a module that requires today's tree", func(f map[string]string) {
			f["go.mod"] += "\nrequire spwn.sh/packages/platform v0.0.0\n"
		}, "go.mod: require spwn.sh/packages/platform v0.0.0"},

		{"owners", "a path of today that does not exist", func(f map[string]string) {
			delete(f, "old/ports/x.go")
		}, "spaces/machine/ports: today: old/ports does not exist"},
		{"owners", "a path of today with two owners", func(f map[string]string) {
			f["spaces/machine/ports/brick.yaml"] = brick("ports", "empty", "today: [old/machines]\n")
		}, "spaces/machine/ports: today: old/machines already migrates into spaces/machine/machines"},
		{"owners", "a path of today that is the skeleton", func(f map[string]string) {
			f["spaces/machine/ports/brick.yaml"] = brick("ports", "empty", "today: [core/call]\n")
		}, "spaces/machine/ports: today: core/call is not a path of today's code"},
		{"owners", "a path of today that leaves the repository", func(f map[string]string) {
			f["spaces/machine/ports/brick.yaml"] = brick("ports", "empty", "today: [../elsewhere]\n")
		}, "spaces/machine/ports: today: ../elsewhere is not a path of today's code"},

		{"layout", "a contract that imports its domain", func(f map[string]string) {
			f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"spwn.sh/primitives/board/internal/domain\"\n"
		}, "primitives/board/contract/post.go: imports internal/domain: a layer imports only the layers before it"},
		{"layout", "a domain that imports a port", func(f map[string]string) {
			f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"spwn.sh/primitives/board/internal/application/ports\"\n"
		}, "primitives/board/internal/domain/board.go: imports internal/application/ports: a layer imports only the layers before it"},
		{"layout", "an application that imports an adapter", func(f map[string]string) {
			f["primitives/board/internal/application/board.go"] = "package application\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/files\"\n"
		}, "primitives/board/internal/application/board.go: imports internal/infrastructure/files: a layer imports only the layers before it"},
		{"layout", "an adapter that imports the composition root", func(f map[string]string) {
			f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board\"\n"
		}, "primitives/board/internal/infrastructure/files/files.go: imports .: a layer imports only the layers before it"},
		{"layout", "an adapter that imports another", func(f map[string]string) {
			f["primitives/board/internal/infrastructure/files/files.go"] = "package files\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n"
		}, "primitives/board/internal/infrastructure/files/files.go: imports internal/infrastructure/fake: an adapter never imports another"},
		{"layout", "a composition root that links the fake", func(f map[string]string) {
			f["primitives/board/composition.go"] = "package board\n\nimport _ \"spwn.sh/primitives/board/internal/infrastructure/fake\"\n"
		}, "primitives/board/composition.go: imports internal/infrastructure/fake: the fake is linked by proofs alone"},
		{"layout", "a domain that reads the clock", func(f map[string]string) {
			f["primitives/board/internal/domain/board.go"] = "package domain\n\nimport _ \"time\"\n"
		}, "primitives/board/internal/domain/board.go: imports time: a contract and a domain are pure"},
		{"layout", "a contract that opens a file", func(f map[string]string) {
			f["primitives/board/contract/post.go"] = "package contract\n\nimport _ \"os\"\n"
		}, "primitives/board/contract/post.go: imports os: a contract and a domain are pure"},
		{"layout", "an application that speaks core's machinery", func(f map[string]string) {
			f["primitives/board/brick.yaml"] = brick("board", "live", "needs: [core/call, core/command]\n")
			f["primitives/board/internal/application/board.go"] = "package application\n\nimport _ \"spwn.sh/core/command\"\n"
		}, "primitives/board/internal/application/board.go: imports core/command: a contract, a domain and an application speak core's vocabulary, never its machinery"},
		{"layout", "code of a brick outside every layer", func(f map[string]string) {
			f["primitives/board/display/thread.go"] = "package display\n"
		}, "primitives/board/display/thread.go: in no layer of the brick"},
	}
	for _, fixture := range fixtures {
		files := sound()
		fixture.do(files)
		verdict := judge(t, files)
		if !slices.ContainsFunc(verdict[fixture.law], func(violation string) bool { return strings.Contains(violation, fixture.says) }) {
			t.Errorf("%s does not refuse %s: it says %q, want %q", fixture.law, fixture.breaks, verdict[fixture.law], fixture.says)
		}
	}
}
