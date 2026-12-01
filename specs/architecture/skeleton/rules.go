package skeleton

import (
	"errors"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/plugin"
	quality "spwn.sh/primitives/quality/contract"
)

// value: one border of the skeleton, a rule of the engine of `primitives/quality` over the tree.
type Rule = quality.Rule[Tree]

// value: the families of the catalogue, in the order the page and the list meet them.
var Families = []quality.Family{
	{Letter: "I", Name: "Imports and layers"},
	{Letter: "V", Name: "Naming and vocabulary"},
	{Letter: "A", Name: "The API surface"},
	{Letter: "R", Name: "One registration line"},
	{Letter: "F", Name: "Fakes only in tests"},
	{Letter: "T", Name: "A test stays in its fence"},
	{Letter: "E", Name: "Errors"},
	{Letter: "G", Name: "Generated files"},
	{Letter: "C", Name: "Comments"},
	{Letter: "S", Name: "Store documents"},
	{Letter: "K", Name: "The configuration border"},
	{Letter: "D", Name: "The tree and its surfaces"},
	{Letter: "P", Name: "A page, in both languages"},
	{Letter: "L", Name: "The command line"},
	{Letter: "M", Name: "The migration"},
	{Letter: "W", Name: "What the program never does"},
}

// value: every border of the skeleton, family by family, in the order of the catalogue.
var Rules = []Rule{
	ruleI01,
	ruleI02,
	ruleI03,
	ruleI04,
	ruleI05,
	ruleI06,
	ruleI07,
	ruleI08,
	ruleI09,
	ruleI10,
	ruleI11,
	ruleI13,
	ruleI14,
	ruleI15,
	ruleI16,
	ruleI17,
	ruleV01,
	ruleV02,
	ruleV03,
	ruleV04,
	ruleV05,
	ruleA03,
	ruleA04,
	ruleA07,
	ruleA08,
	ruleR01,
	ruleF01,
	ruleF02,
	ruleF05,
	ruleF08,
	ruleT01,
	ruleT02,
	ruleT03,
	ruleT04,
	ruleT05,
	ruleT06,
	ruleT07,
	ruleE01,
	ruleE02,
	ruleE03,
	ruleE04,
	ruleE05,
	ruleE06,
	ruleE07,
	ruleG04,
	ruleC03,
	ruleS01,
	ruleS02,
	ruleS03,
	ruleS07,
	ruleS08,
	ruleS09,
	ruleS10,
	ruleS11,
	ruleS12,
	ruleS13,
	ruleS14,
	ruleK01,
	ruleK02,
	ruleK05,
	ruleD01,
	ruleD02,
	ruleD04,
	ruleD05,
	ruleD07,
	ruleD08,
	ruleP01,
	ruleP02,
	ruleP03,
	ruleP04,
	ruleP05,
	ruleP06,
	ruleL01,
	ruleL02,
	ruleL03,
	ruleL04,
	ruleL05,
	ruleL06,
	ruleL07,
	ruleL08,
	ruleL09,
	ruleL10,
	ruleL11,
	ruleL12,
	ruleL13,
	ruleL14,
	ruleL15,
	ruleL16,
	ruleL17,
	ruleL18,
	ruleL19,
	ruleL20,
	ruleL21,
	ruleM01,
	ruleM02,
	ruleM03,
	ruleM04,
	ruleM05,
	ruleW01,
	ruleW02,
	ruleW03,
	ruleW04,
}

var (

	// value: the layers of a brick, each importing only the ones before it; the last is its proofs, and everything
	// that exists for them alone.
	layers = []string{"contract", "internal/domain", "internal/application", "internal/infrastructure", ".", marker}
)

const (
	domainLayer         = 1
	applicationLayer    = 2
	infrastructureLayer = 3

	specsLayer = 5

	// value: the zone of the vocabulary and the machinery, whose bricks are one flat package each.
	kernel = "core/kernel"
	// value: the module's path of the API, and of the suite every extension runs.
	api         = "core/extension"
	conformance = "core/engine/specs/extensiontest"
	// value: the zone under the three spaces, and its bricks that are the one door to a real system each.
	engineZone = "core/engine"

	// value: the one file outside the spaces that names their bricks.
	coreFile = "core/core.go"
	// value: the one folder name that marks test-only code in Go, in a unit and at the root.
	marker    = "specs"
	scriptAPI = "@spwn/extension"

	// value: the declaration of the one program, and the one file of it that names an extension.
	programFile  = "program.yaml"
	programsList = "extensions.go"
	// value: the plugin API, which the manifest of a plugin is a value of and its code is written with; the source of
	// the plugins; the one file of the store that lists the effects; the file an effect is.
	pluginAPI   = "core/plugin"
	pluginsKind = "plugins"
	storesList  = "store.go"
	effectFile  = "effect.go"
	// value: the one folder that reads the file of the configuration and the environment.
	configurationAdapter = "core/engine/engine/internal/infrastructure/process"

	// value: the one page that says where each unit comes from, generated from the migration map.
	MapPage = "docs/reference/map.md"
)

// value: how much a README owes: its purpose alone, what it owns and never does, or the contract of an outline.
type form int

const (
	bare form = iota
	bordered
	outlined
)

// value: the folders that hold zones and are none: `core`, which holds four.
func (t Tree) parents() []string {
	var parents []string
	for _, zonePath := range t.zonePaths() {
		if parent := path.Dir(zonePath); parent != "." && !slices.Contains(parents, parent) {
			parents = append(parents, parent)
		}
	}
	return parents
}

// value: the three spaces of the product, the one that leans on nothing first: a space leans on the ones before it.
var threeSpaces = []string{"machine", "agent", "os"}

// value: whether a path is under a marked folder, said from the unit it is in or from the root.
func underSpecs(p string) bool {
	return strings.Contains("/"+p+"/", "/"+marker+"/")
}

// invariant: the mark is a place, never a name: the folder of a unit is the unit, whatever it is called, so a unit
// named as the mark holds product code, and its own proofs sit under the marked folder inside it.
func (t Tree) tests(p string) bool {
	return underSpecs(strings.TrimPrefix(p, t.brickOf(p)))
}

func (t Tree) proof(file string) bool {
	return strings.HasSuffix(file, "_test.go") || t.tests(file)
}

// value: the layered units: the live bricks in Go outside the kernel and the programs, and every extension.
func (t Tree) layered() []string {
	return slices.DeleteFunc(t.brickPaths(), func(brickPath string) bool {
		brick := t.Bricks[brickPath]
		return brick.Status != "living" || brick.Language != "go" || brick.Zone == kernel || t.Zones[brick.Zone].Program
	})
}

func (t Tree) extensions() []string {
	return slices.DeleteFunc(t.brickPaths(), func(brickPath string) bool { return t.Bricks[brickPath].Extension == nil })
}

// value: every import of every Go file of the layered bricks, with the layer of the file and, for an import of
// the same brick, the folder it reaches.
func (t Tree) eachImport(visit func(file string, layer int, dir, imported, within string, own bool)) []string {
	var v []string
	for _, brickPath := range t.layered() {
		for _, file := range t.files(brickPath, isGo) {
			dir := path.Dir(strings.TrimPrefix(file, brickPath+"/"))
			layer := layerOf(dir)
			if layer < 0 {
				v = append(v, file+": in no layer of the brick")
				continue
			}
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				within, own := strings.CutPrefix(inside+"/", brickPath+"/")
				within = strings.TrimSuffix(within, "/")
				if within == "" {
					within = "."
				}
				visit(file, layer, dir, imported, within, isLocal && own)
			}
		}
	}
	return v
}

// value: the folder of the fake systems the root shares: the cases of its programs, the rows a real run wrote, and
// the cases that wait for one.

func word(key string) *regexp.Regexp {
	return regexp.MustCompile(`(^|[^a-z0-9-])` + regexp.QuoteMeta(key) + `($|[^a-z0-9-])`)
}

// value: every folder of a kind of a source: the store's, and the ones an extension ships for a kind it owns.
func (t Tree) kindPaths() []string {
	var kinds []string
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			kinds = append(kinds, zonePath+"/"+kind.Name)
		}
	}
	for _, brickPath := range t.extensions() {
		for _, kind := range t.entries(brickPath + "/store") {
			kinds = append(kinds, brickPath+"/store/"+kind.Name())
		}
	}
	return kinds
}

// value: every entry of a source, each by its path without `.yaml`: its document is that path and `.yaml`, and the
// folder of that path, when there is one, carries its files.
func (t Tree) entryPaths() []string {
	var entries []string
	for _, kindPath := range t.kindPaths() {
		for _, entry := range t.entries(kindPath) {
			if name, isDocument := strings.CutSuffix(entry.Name(), ".yaml"); isDocument && !entry.IsDir() {
				entries = append(entries, kindPath+"/"+name)
			}
		}
	}
	return entries
}

// value: what the document of an entry of the store names: the sizes it is made of, and what it holds.
type document struct {
	Image    string   `yaml:"image"`
	Packs    []string `yaml:"packs"`
	Plugins  []string `yaml:"plugins"`
	Requires []string `yaml:"requires"`
	Provides []string `yaml:"provides"`
	Settings []struct {
		Name string `yaml:"name"`
	} `yaml:"settings"`
}

func (t Tree) document(entryPath string) document {
	var d document
	raw, _ := fs.ReadFile(t.FS, entryPath+".yaml")
	_ = decodeLoose(raw, &d)
	return d
}

// value: the word the plugin replaced, as a word: a path that holds it as a folder (`package/src`) is not it.
var retired = regexp.MustCompile(`(?i)(^|[^/\w-])packages?($|[^/\w-])`)

// value: the plugins of the store, each by its folder: the entries of the source of plugins that no extension ships.
func (t Tree) pluginPaths() []string {
	return slices.DeleteFunc(t.entryPaths(), func(entryPath string) bool {
		return path.Base(path.Dir(entryPath)) != pluginsKind || t.Bricks[t.brickOf(entryPath)].Extension != nil
	})
}

// value: the manifest of a plugin, read as the API declares it: a key the API does not have is an error.
func (t Tree) manifest(pluginPath string) (plugin.Manifest, *schema.Node, error) {
	raw, err := fs.ReadFile(t.FS, pluginPath+".yaml")
	if err != nil {
		return plugin.Manifest{}, nil, errors.New("it has no document")
	}
	m, root, refusals := plugin.Document.Parse(pluginPath+".yaml", raw)
	if len(refusals) > 0 {
		return m, root, refusals
	}
	return m, root, nil
}

var (
	scriptImport = regexp.MustCompile(`(?m)^\s*(?:import|export)\b[^'"\n;=]*?\bfrom\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]`)
)

func isScript(name string) bool {
	return path.Ext(name) == ".ts" || path.Ext(name) == ".tsx"
}

// value: what a TypeScript file imports, a relative import as its path from the root.
func (t Tree) scriptImports(file string) []string {
	raw, _ := fs.ReadFile(t.FS, file)
	var imports []string
	for _, match := range scriptImport.FindAllStringSubmatch(string(raw), -1) {
		spec := match[1] + match[2] + match[3]
		if strings.HasPrefix(spec, ".") {
			spec = path.Join(path.Dir(file), spec)
		}
		imports = append(imports, spec)
	}
	return imports
}

var writes = regexp.MustCompile(`\bos\.(WriteFile|Create|CreateTemp|OpenFile|Mkdir|MkdirAll|MkdirTemp|Remove|RemoveAll|Rename|Symlink|Link|Chmod|Chown|Lchown|Chtimes|Truncate)\(`)

// value: the packages a face draws with and the ones it reaches its shell with, and the libraries of a test.
var (
	testLibraries = []string{"vitest", "@jterrazz/test", "@testing-library"}
)

// value: whether an import is one of a list of packages, or a path inside one.
func of(names []string, spec string) bool {
	return slices.ContainsFunc(names, func(name string) bool { return spec == name || strings.HasPrefix(spec, name+"/") })
}

// invariant: a test file of any zone imports the libraries of a test, said once for every rule that reads imports.
func proves(file, spec string) bool {
	return (strings.Contains(file, ".test.") || strings.Contains(file, "/__tests__/")) && of(testLibraries, spec)
}

// value: one way from the skeleton into what it replaces, kept until the program of this tree answers in its place.
type Bridge struct {
	Path    string
	Reaches string
}

// value: the bridges to delete at the swap. Each is one folder, the only place that imports what is replaced and
// says its words; deleting one is deleting its folder and its line, and the swap is done when this table is empty.
var Bridges = []Bridge{
	{"app/desktop/src/infrastructure/outbound/replaced-engine", "the engine the Mac of the owner runs, until the engine of this tree answers the desktop"},
}

// value: the bridge of the table a path is in, empty for any other path.
func bridgeOf(p string) string {
	for _, bridge := range Bridges {
		if strings.HasPrefix(p+"/", bridge.Path+"/") {
			return bridge.Path
		}
	}
	return ""
}

// value: whether a TypeScript file is written by a generator: the types of a display, and what says so in its name.
func generated(file string) bool {
	return strings.HasSuffix(file, "/display/contract.ts") || strings.Contains(file, ".generated.")
}

// value: the two words the Agent space gave up for the closed place an agent works in, in the singular: no page, no
// declaration and no folder says one. Code is left alone, where the same letters name what a core is composed with.

// value: the destination of what goes nowhere.
const Deleted = "deleted"

// value: what a path of the skeleton is, as the map says it; empty for a path that is no unit.
func (t Tree) Kind(p string) string {
	if brick, isBrick := t.Bricks[p]; isBrick {
		switch {
		case brick.Extension != nil:
			return "extension"
		case t.Zones[brick.Zone].Program:
			return "program"
		case brick.Zone == "primitives":
			return "primitive"
		case strings.HasPrefix(brick.Zone, "core/"):
			return "core"
		}
		return brick.Zone
	}
	if _, isHost := t.Faces[p]; isHost {
		return "face"
	}
	if _, isUnit := t.Units[p]; isUnit {
		return path.Dir(p)
	}
	if zone, isZone := t.Zones[p]; isZone {
		switch {
		case zone.API:
			return "core"
		case zone.Space != "":
			return "space"
		}
		return "zone"
	}
	if zone, isZone := t.Zones[path.Dir(p)]; isZone && zone.kind(path.Base(p)) {
		return "kind"
	}
	return ""
}

// value: the row of the migration map a path has, and whether it has one.
func (t Tree) Row(p string) (Origin, bool) {
	i := slices.IndexFunc(t.Origins, func(o Origin) bool { return o.Path == p })
	if i < 0 {
		return Origin{}, false
	}
	return t.Origins[i], true
}

func layerOf(dir string) int {
	if dir == presenters || strings.HasPrefix(dir, presenters+"/") {
		return domainLayer
	}
	for i, layer := range layers {
		if dir == layer || layer != "." && strings.HasPrefix(dir, layer+"/") {
			return i
		}
	}
	return -1
}
