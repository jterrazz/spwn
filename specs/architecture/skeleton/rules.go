package skeleton

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

// value: one border of the skeleton: its name in plain words, what it protects, and the check that refuses a tree
// which crosses it.
type Rule struct {
	Name     string
	Protects string
	Check    func(Tree) []string
}

var Rules = []Rule{
	{"a folder is its README and its declaration", "a reader learns what a unit is for from one sentence, and the sentence cannot drift from the declaration", Tree.described},
	{"a brick holds only the names of the anatomy", "every brick reads the same way, in Go and in TypeScript", Tree.anatomy},
	{"an empty brick is empty, a live brick holds code", "code enters a brick in a pull request that flips its state, never unseen", Tree.emptiness},
	{"zones import downward only", "core/kernel <- core/extension <- core/machine <- core/agent <- apps; a primitive sees the kernel alone, an extension the API alone, and ui and store see nothing", Tree.zoneOrder},
	{"a primitive needs no brick", "a primitive stands alone: it can be used, and judged, with nothing else of the product", Tree.standalone},
	{"no cycle of needs", "every brick can be built, proved and read before the bricks that need it", Tree.acyclic},
	{"one noun, one owner", "a call is answered by exactly one unit, the one it is named after", Tree.nouns},
	{"a brick reaches another through its contract, and only if it needs it", "a brick can change everything behind its contract without breaking a neighbour, and its declaration tells the truth about what it depends on", Tree.throughContracts},
	{"layers import leftward only", "contract <- domain <- application <- infrastructure <- composition: a rule never depends on a technology", Tree.layers},
	{"a contract and a domain do no I/O", "what is true with nothing running stays true: no file, no network, no clock, no process", Tree.purity},
	{"a contract, a domain and an application speak the vocabulary of the kernel", "the machinery that derives programs is for adapters, proofs and programs alone", Tree.vocabulary},
	{"only the composition root names an adapter", "a technology is swapped in one file, and the fake is linked by proofs alone", Tree.adapters},
	{"an extension imports the API, the standard library and itself", "an extension can be read, proved and deleted alone: it knows no brick of the core and no other extension", Tree.extensionImports},
	{"an extension exports one value", "everything an extension adds to a program is the value its `extension.go` answers, so one file says what it is", Tree.extensionValue},
	{"an extension reaches the world through its grants", "the handle is the only way to a machine, and a file of the host is touched by an adapter of an extension that declared it", Tree.extensionWorld},
	{"only the list of a program names an extension", "an extension is added or deleted with an empty diff in the core, the primitives, ui and the hosts", Tree.unnamed},
	{"only the adapter of the configuration reads the environment", "how the program runs is read once, in one place, and each unit is handed its own section: no unit reads a variable of its own", Tree.environment},
	{"a configuration key is no setting and no key of a Machinefile", "how the PROGRAM runs is kept apart, by name, from a state of the owner's machine and from what a machine should be", Tree.configured},
	{"a display never fetches", "a display draws the document it is given, so every host shows the same thing: it imports its own files, the generated types of its contract, the API and ui", Tree.displays},
	{"a host holds no rule", "a page of the web and the window of the app are thin: a display, ui, and the asking", Tree.hosts},
	{"TypeScript keeps the same layers", "a brick reads the same in both languages: the same folder names, the same direction", Tree.scriptLayers},
	{"the store is entries, each declared", "everything installable by name is a folder and a manifest, of a kind the shelf lists", Tree.shelf},
	{"the skeleton imports nothing it replaces", "the new tree builds and is read with the old one deleted", Tree.apart},
	{"the skeleton never points back", "the new tree is read as if nothing came before it: nothing outside the folder of what it replaces names that folder, the one line that sets it aside for the toolchain excepted", Tree.silent},
	{"the migration map gives every path one owner", "what is replaced has exactly one destination, and the map cannot rot", Tree.owners},
}

var (
	states    = []string{"outline", "living"}
	languages = []string{"go", "typescript", "swift"}
	rings     = []string{"vocabulary", "machinery"}
	// value: the names a brick's folder may hold, and nothing else.
	facets = []string{"README.md", "brick.yaml", "contract", "internal", "composition.go", "specs", "standin", "skill", "display", "web", "package"}
	// value: the names the folder of an extension may hold: the same anatomy, declared by its one value.
	extensionFacets = []string{"README.md", "extension.yaml", "extension.go", "contract", "internal", "specs", "skill", "display", "store"}
	// value: the names the folder of a program may hold, beside its binaries.
	programFacets = []string{"README.md", "brick.yaml", "extensions.go", "program.go", "specs", "window"}
	// value: the layers of a brick, each importing only the ones before it; the last two are proofs.
	layers = []string{"contract", "internal/domain", "internal/application", "internal/infrastructure", ".", "specs", "standin"}
	// value: the libraries the module may require, and the places that import each.
	// invariant: the folder of these rules may import each of them too.
	libraries = map[string][]string{"go.yaml.in/yaml/v3": {
		"primitives/store", "core/extension/host", configurationAdapter,
		"core/machine/setting/internal/infrastructure/files", "core/machine/machinefile/internal/infrastructure/files",
	}}
	// value: what the standard library reaches the world through, closed to a contract and a domain.
	impure = []string{"os", "os/exec", "os/signal", "net", "net/http", "io/fs", "time", "math/rand", "math/rand/v2", "syscall"}
	// value: what reaches a machine or the host without the handle, closed to an extension; `os` opens to its adapters
	// with the grant below.
	reaching = []string{"os", "os/exec", "os/signal", "net", "net/http", "syscall"}
)

const (
	domainLayer         = 1
	applicationLayer    = 2
	infrastructureLayer = 3
	compositionLayer    = 4
	specsLayer          = 5

	// value: the zone of the vocabulary and the machinery, whose bricks are one flat package each.
	kernel = "core/kernel"
	// value: the module's path of the API, and of the suite every extension runs.
	api          = "core/extension"
	conformance  = "core/extension/extensiontest"
	scriptAPI    = "@spwn/extension"
	hostFiles    = "host-files"
	programsList = "extensions.go"
	// value: the one folder that reads the file of the configuration and the environment.
	configurationAdapter = "core/machine/engine/internal/infrastructure/process"
	// value: the one file outside the folder of what is replaced that names it: the toolchain is told to leave it.
	toolchain = "studio.config.ts"
)

func (t Tree) described() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		if zone.Path != zonePath {
			v = append(v, fmt.Sprintf("%s/zone.yaml: declares the zone %q", zonePath, zone.Path))
		}
		v = append(v, t.readme(zonePath, zonePath, zone.Purpose, true)...)
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			if brick.Name != path.Base(brickPath) {
				v = append(v, fmt.Sprintf("%s/extension.yaml: declares the extension %q: run `make skeleton-generate`", brickPath, brick.Name))
			}
			v = append(v, t.readme(brickPath, path.Base(brickPath), brick.Purpose, true)...)
			continue
		}
		if brick.Name != path.Base(brickPath) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: declares the brick %q", brickPath, brick.Name))
		}
		if !slices.Contains(states, brick.State) || !slices.Contains(languages, brick.Language) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: state %q or language %q is not one of %v and %v", brickPath, brick.State, brick.Language, states, languages))
		}
		if (brick.Zone == kernel) != slices.Contains(rings, brick.Ring) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: a brick of the kernel, and only one, declares its ring, one of %v", brickPath, rings))
		}
		v = append(v, t.readme(brickPath, brick.Name, brick.Purpose, brick.State == "living" && brick.Zone != kernel)...)
	}
	for _, parent := range t.parents() {
		if raw, _ := fs.ReadFile(t.FS, parent+"/README.md"); !strings.HasPrefix(string(raw), "# "+parent+"\n\n") {
			v = append(v, parent+"/README.md: a folder of zones opens with its title and says what its zones are")
		}
	}
	if _, err := fs.Stat(t.FS, t.Product.Laws+"/README.md"); err != nil {
		v = append(v, "product.yaml: the laws live in "+t.Product.Laws+", which holds no README")
	}
	for _, part := range t.Product.Parts {
		if !slices.Contains([]string{"running", "being-made"}, part.State) || !slices.Contains([]string{"machine", "agent", "os"}, part.Space) {
			v = append(v, fmt.Sprintf("product.yaml: the part %s has state %q in space %q", part.Name, part.State, part.Space))
		}
		for _, home := range part.Home {
			_, isZone := t.Zones[home]
			if _, isBrick := t.Bricks[home]; !isZone && !isBrick {
				v = append(v, fmt.Sprintf("product.yaml: the part %s lives in %s, which is no zone and no brick", part.Name, home))
			}
		}
	}
	return v
}

// invariant: a README opens with its title and its purpose. A zone and a live brick then say what they own and
// what they never do; an empty brick and a brick of core say nothing more, but what they never do.
func (t Tree) readme(dir, title, purpose string, borders bool) []string {
	var v []string
	if end := strings.TrimSuffix(purpose, "."); purpose == "" || end == purpose || strings.ContainsAny(end, "\n?!") || strings.Contains(end, ". ") {
		v = append(v, dir+": its purpose is not one sentence")
	}
	raw, _ := fs.ReadFile(t.FS, dir+"/README.md")
	opening := "# " + title + "\n\n" + purpose + "\n"
	rest, opens := strings.CutPrefix(string(raw), opening)
	switch {
	case !opens:
		v = append(v, dir+"/README.md: does not open with its title and its purpose, word for word")
	case borders && (!strings.Contains(rest, "\n## Owns\n\n- ") || !strings.Contains(rest, "\n## Never\n\n- ")):
		v = append(v, dir+"/README.md: does not say what it owns and what it never does, under `## Owns` and `## Never`")
	case !borders && rest != "" && !strings.HasPrefix(rest, "\n## Never\n\n- "):
		v = append(v, dir+"/README.md: says more than its purpose and what it never does")
	}
	return v
}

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

func (t Tree) anatomy() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, entry := range t.entries(zonePath) {
			name := entry.Name()
			_, isBrick := t.Bricks[zonePath+"/"+name]
			ofTheAPI := zone.API && !entry.IsDir() && (isGo(name) || name == "api.txt")
			if !isBrick && !ofTheAPI && name != "README.md" && name != "zone.yaml" && !slices.Contains(zone.Holds, name) && !slices.Contains(zone.Kinds, name) {
				v = append(v, fmt.Sprintf("%s/%s: neither a brick nor a name its zone declares", zonePath, name))
			}
		}
	}
	for _, parent := range t.parents() {
		for _, entry := range t.entries(parent) {
			if _, isZone := t.Zones[parent+"/"+entry.Name()]; !isZone && entry.Name() != "README.md" {
				v = append(v, fmt.Sprintf("%s/%s: sits among zones and is not one", parent, entry.Name()))
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, entry := range t.entries(brickPath) {
			name := entry.Name()
			known := slices.Contains(facets, name)
			switch {
			case brick.Extension != nil:
				known = slices.Contains(extensionFacets, name)
			case brick.Zone == kernel:
				known = name == "README.md" || name == "brick.yaml" || !entry.IsDir() && isGo(name)
			case brick.Zone == "apps":
				known = slices.Contains(programFacets, name) || slices.Contains(brick.Programs, name)
			}
			if !known {
				v = append(v, fmt.Sprintf("%s/%s: not a name of the anatomy", brickPath, name))
			}
		}
		for _, entry := range t.entries(brickPath + "/internal") {
			if !slices.Contains(layers, "internal/"+entry.Name()) {
				v = append(v, fmt.Sprintf("%s/internal/%s: not a layer", brickPath, entry.Name()))
			}
		}
	}
	return v
}

func (t Tree) emptiness() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		switch held := t.files(brickPath, func(string) bool { return true }); brick.State {
		case "outline":
			for _, name := range held {
				if name != brickPath+"/README.md" && name != brickPath+"/brick.yaml" {
					v = append(v, name+": inside a brick declared empty")
				}
			}
			if len(brick.Publishes.Calls) > 0 {
				v = append(v, brickPath+"/brick.yaml: an empty brick publishes nothing yet")
			}
		case "living":
			if !slices.ContainsFunc(held, isCode) {
				v = append(v, brickPath+": declared live, and holds no code")
			}
		}
	}
	return v
}

func (t Tree) zoneOrder() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		for _, imported := range t.Zones[zonePath].Imports {
			if _, isZone := t.Zones[imported]; !isZone || imported == zonePath {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, which is no other zone", zonePath, imported))
			} else if slices.Contains(t.Zones[imported].Imports, zonePath) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, which imports it back", zonePath, imported))
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, need := range brick.Needs {
			target, isBrick := t.Bricks[need]
			switch {
			case !isBrick || need == brickPath:
				v = append(v, fmt.Sprintf("%s: needs %s, which is no other brick", brickPath, need))
			case target.Zone != brick.Zone && !slices.Contains(t.Zones[brick.Zone].Imports, target.Zone):
				v = append(v, fmt.Sprintf("%s: needs %s, and %s does not import %s: zones import downward only", brickPath, need, brick.Zone, target.Zone))
			}
		}
	}
	for _, file := range t.zoneFiles(isGo) {
		from := t.zoneOf(file)
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			to := t.zoneOf(inside)
			if !isLocal || to == "" || to == from || slices.Contains(t.Zones[from].Imports, to) || t.specimenInAProof(file, inside) {
				continue
			}
			v = append(v, fmt.Sprintf("%s: imports %s, and %s does not import %s: zones import downward only", file, inside, from, to))
		}
	}
	return v
}

func proof(file string) bool {
	return strings.HasSuffix(file, "_test.go") || strings.Contains(file, "/specs/")
}

// value: whether an import is the specimen extension, named by a proof: the one extension anything but a program's
// list may name, so that no proof of the core names an extension a program ships.
func (t Tree) specimenInAProof(file, inside string) bool {
	zone := t.Zones[t.zoneOf(inside)]
	return zone.Specimen != "" && proof(file) && strings.HasPrefix(inside+"/", zone.Path+"/"+zone.Specimen+"/")
}

func (t Tree) standalone() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, need := range brick.Needs {
			if t.Bricks[need].Zone == brick.Zone && t.Zones[brick.Zone].Standalone {
				v = append(v, fmt.Sprintf("%s: needs %s, and a brick of %s needs no brick of it", brickPath, need, brick.Zone))
			}
		}
	}
	return v
}

func (t Tree) acyclic() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		if loop := t.cycle(brickPath, []string{brickPath}); loop != nil {
			v = append(v, "a cycle of needs: "+strings.Join(loop, " -> "))
		}
	}
	return v
}

func (t Tree) cycle(start string, trail []string) []string {
	for _, need := range t.Bricks[trail[len(trail)-1]].Needs {
		if need == start {
			return append(trail, need)
		}
		if _, isBrick := t.Bricks[need]; !isBrick || slices.Contains(trail, need) {
			continue
		}
		if loop := t.cycle(start, append(slices.Clone(trail), need)); loop != nil {
			return loop
		}
	}
	return nil
}

func (t Tree) nouns() []string {
	var v []string
	named := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if other, taken := named[brick.Name]; taken {
			v = append(v, fmt.Sprintf("%s: %s already has that name, and a call is named <brick>.<verb>", brickPath, other))
		}
		named[brick.Name] = brickPath
		for _, published := range brick.Publishes.Calls {
			if !strings.HasPrefix(published, brick.Name+".") {
				v = append(v, fmt.Sprintf("%s/brick.yaml: publishes the call %s, which is not named %s.<verb>", brickPath, published, brick.Name))
			}
		}
	}
	return v
}

func (t Tree) throughContracts() []string {
	var v []string
	for _, file := range t.goFiles() {
		home := t.brickOf(file)
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			owner := t.brickOf(inside)
			if !isLocal || home == "" || owner == "" || owner == home || t.Bricks[owner].Extension != nil || t.Bricks[home].Extension != nil {
				continue
			}
			door := strings.TrimPrefix(strings.TrimPrefix(inside, owner), "/")
			lists := t.Bricks[home].Zone == "apps" || t.Bricks[home].Composes
			switch target := t.Bricks[owner]; {
			case !slices.Contains(t.Bricks[home].Needs, owner):
				v = append(v, fmt.Sprintf("%s: imports %s, which %s/brick.yaml does not need", file, owner, home))
			case target.Zone != kernel && door == "" && !lists:
				v = append(v, fmt.Sprintf("%s: imports the composition root of %s, which a program or the brick that composes its zone alone lists: a brick reaches another through its contract", file, owner))
			case target.Zone != kernel && door == "standin" && !proof(file):
				v = append(v, fmt.Sprintf("%s: imports %s/standin, which stands in for the brick in proofs alone", file, owner))
			case target.Zone != kernel && door != "" && door != "contract" && door != "standin":
				v = append(v, fmt.Sprintf("%s: imports %s/%s: a brick reaches another through its contract alone", file, owner, door))
			}
		}
	}
	return v
}

// value: the layered units: the live bricks in Go outside the kernel and the programs, and every extension.
func (t Tree) layered() []string {
	return slices.DeleteFunc(t.brickPaths(), func(brickPath string) bool {
		brick := t.Bricks[brickPath]
		return brick.State != "living" || brick.Language != "go" || brick.Zone == kernel || brick.Zone == "apps"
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

func (t Tree) layers() []string {
	var v []string
	outside := t.eachImport(func(file string, layer int, _, _, within string, own bool) {
		if own && layerOf(within) > layer {
			v = append(v, fmt.Sprintf("%s: imports %s: a layer imports only the layers before it (%s)", file, within, "contract <- domain <- application <- infrastructure <- composition"))
		}
	})
	return append(outside, v...)
}

func (t Tree) purity() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		if layer <= domainLayer && slices.Contains(impure, imported) {
			v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain do no I/O; what needs the world is a port of the application, filled by an adapter", file, imported))
		}
	})
	return v
}

func (t Tree) vocabulary() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		inside, isLocal := local(imported)
		if isLocal && layer <= applicationLayer && t.Bricks[t.brickOf(inside)].Ring == "machinery" {
			v = append(v, fmt.Sprintf("%s: imports %s, machinery of core: a contract, a domain and an application speak its vocabulary alone", file, inside))
		}
	})
	return v
}

func (t Tree) adapters() []string {
	var v []string
	t.eachImport(func(file string, layer int, dir, _, within string, own bool) {
		proof := layer == specsLayer || strings.HasSuffix(file, "_test.go")
		switch {
		case !own || adapter(within) == "" || adapter(within) == adapter(dir):
		case adapter(within) == "fake" && !proof:
			v = append(v, fmt.Sprintf("%s: imports %s: the fake is linked by proofs alone", file, within))
		case layer == infrastructureLayer:
			v = append(v, fmt.Sprintf("%s: imports %s: an adapter never imports another", file, within))
		case layer != compositionLayer && !proof:
			v = append(v, fmt.Sprintf("%s: imports %s: only the composition root names an adapter", file, within))
		}
	})
	return v
}

func (t Tree) extensionImports() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, file := range t.files(brickPath, isGo) {
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				first, _, _ := strings.Cut(imported, "/")
				switch {
				case !isLocal && !strings.Contains(first, "."), inside == api, inside == conformance && proof(file), strings.HasPrefix(inside+"/", brickPath+"/"):
				case t.Bricks[t.brickOf(inside)].Extension != nil:
					v = append(v, fmt.Sprintf("%s: imports %s: an extension never imports another", file, inside))
				default:
					v = append(v, fmt.Sprintf("%s: imports %s: an extension imports the API (%s), the standard library and itself", file, imported, api))
				}
			}
		}
	}
	return v
}

func (t Tree) extensionValue() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		var exported []string
		for _, entry := range t.entries(brickPath) {
			name := brickPath + "/" + entry.Name()
			if entry.IsDir() || !isGo(name) || strings.HasSuffix(name, "_test.go") {
				continue
			}
			raw, _ := fs.ReadFile(t.FS, name)
			parsed, err := parser.ParseFile(token.NewFileSet(), name, raw, parser.SkipObjectResolution)
			if err != nil {
				v = append(v, name+": unreadable: "+err.Error())
				continue
			}
			for _, declared := range parsed.Decls {
				switch declared := declared.(type) {
				case *ast.FuncDecl:
					if declared.Name.IsExported() && declared.Recv == nil {
						exported = append(exported, declared.Name.Name)
					}
				case *ast.GenDecl:
					for _, spec := range declared.Specs {
						switch spec := spec.(type) {
						case *ast.TypeSpec:
							if spec.Name.IsExported() {
								exported = append(exported, spec.Name.Name)
							}
						case *ast.ValueSpec:
							for _, name := range spec.Names {
								if name.IsExported() {
									exported = append(exported, name.Name)
								}
							}
						}
					}
				}
			}
		}
		if !slices.Equal(exported, []string{"Extension"}) {
			v = append(v, fmt.Sprintf("%s: exports %v: an extension exports one value, the `Extension` of its extension.go", brickPath, exported))
		}
	}
	return v
}

func (t Tree) extensionWorld() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		home := t.Bricks[t.brickOf(file)]
		if home.Extension == nil || proof(file) || !slices.Contains(reaching, imported) {
			return
		}
		switch {
		case layer <= applicationLayer:
			v = append(v, fmt.Sprintf("%s: imports %s: the contract, the domain and the application of an extension reach a machine through the handle, and the host through a port", file, imported))
		case imported != "os":
			v = append(v, fmt.Sprintf("%s: imports %s: no grant opens it to an extension; a command runs on a machine through the handle", file, imported))
		case layer != infrastructureLayer || !slices.Contains(home.Extension.Grants, hostFiles):
			v = append(v, fmt.Sprintf("%s: imports os: only an adapter of an extension that declares the grant `%s` touches a file of the host", file, hostFiles))
		}
	})
	return v
}

var environment = regexp.MustCompile(`\bos\.(Getenv|LookupEnv|Environ|ExpandEnv)\b|\bprocess\.env\b|\bimport\.meta\.env\b`)

func (t Tree) environment() []string {
	var v []string
	for _, file := range t.zoneFiles(isCode) {
		if strings.HasPrefix(file, configurationAdapter+"/") || proof(file) || strings.Contains(file, ".test.") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := environment.FindString(string(raw)); said != "" {
			v = append(v, fmt.Sprintf("%s: says %s: only %s reads the environment; a unit declares its section of the configuration and is handed its values", file, said, configurationAdapter))
		}
	}
	return v
}

func (t Tree) configured() []string {
	var v []string
	owners := map[string]string{}
	for _, brickPath := range t.extensions() {
		for _, setting := range t.Bricks[brickPath].Extension.Settings {
			owners[setting] = "the setting of " + brickPath
		}
		for _, key := range t.Bricks[brickPath].Extension.Keys {
			owners[key] = "the Machinefile key of " + brickPath
		}
	}
	for _, brickPath := range t.extensions() {
		for _, key := range t.Bricks[brickPath].Extension.Configuration {
			if other, taken := owners[key]; taken {
				v = append(v, fmt.Sprintf("%s/extension.yaml: the configuration key %s has the name of %s: how the program runs is neither a state of a machine nor what a machine should be", brickPath, key, other))
			}
		}
	}
	return v
}

func (t Tree) unnamed() []string {
	var v []string
	type name struct {
		extension, word string
		says            *regexp.Regexp
	}
	var names []name
	home := ""
	for _, brickPath := range t.extensions() {
		brick := t.Bricks[brickPath]
		if home = brick.Zone; t.Zones[home].Specimen == path.Base(brickPath) {
			continue
		}
		for _, given := range brick.Extension.Names() {
			names = append(names, name{brickPath, given, word(given)})
		}
	}
	for _, file := range t.zoneFiles(func(string) bool { return true }) {
		program := t.Bricks[t.brickOf(file)].Zone == "apps"
		if t.zoneOf(file) == home || strings.Contains(file, ".generated.") || program && (path.Base(file) == programsList || proof(file)) {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, name := range names {
			if name.says.Match(raw) {
				v = append(v, fmt.Sprintf("%s: says %q, a name %s gives: only the list of a program, `%s`, names an extension", file, name.word, name.extension, programsList))
			}
		}
	}
	return v
}

func word(key string) *regexp.Regexp {
	return regexp.MustCompile(`(^|[^a-z0-9-])` + regexp.QuoteMeta(key) + `($|[^a-z0-9-])`)
}

// value: every entry of a shelf: the store's, and the ones an extension ships for a kind it owns.
func (t Tree) entryPaths() []string {
	var entries []string
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			for _, entry := range t.entries(zonePath + "/" + kind) {
				entries = append(entries, zonePath+"/"+kind+"/"+entry.Name())
			}
		}
	}
	for _, brickPath := range t.extensions() {
		for _, kind := range t.entries(brickPath + "/store") {
			for _, entry := range t.entries(brickPath + "/store/" + kind.Name()) {
				entries = append(entries, brickPath+"/store/"+kind.Name()+"/"+entry.Name())
			}
		}
	}
	return entries
}

func (t Tree) shelf() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, kind := range t.entries(brickPath + "/store") {
			if !slices.Contains(t.Bricks[brickPath].Extension.Kinds, kind.Name()) {
				v = append(v, fmt.Sprintf("%s/store/%s: an extension ships entries of the kinds it declares alone", brickPath, kind.Name()))
			}
		}
	}
	for _, entryPath := range t.entryPaths() {
		var entry struct {
			Kind string `yaml:"kind"`
			Name string `yaml:"name"`
		}
		raw, _ := fs.ReadFile(t.FS, entryPath+"/entry.yaml")
		if err := decodeLoose(raw, &entry); err != nil || entry.Kind != path.Base(path.Dir(entryPath)) || entry.Name != path.Base(entryPath) {
			v = append(v, fmt.Sprintf("%s: an entry is a folder with an entry.yaml that declares its own kind and name", entryPath))
		}
	}
	return v
}

var (
	scriptImport = regexp.MustCompile(`(?m)^\s*(?:import|export)\b[^'"\n;=]*?\bfrom\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]`)
	fetches      = regexp.MustCompile(`\b(fetch|XMLHttpRequest|WebSocket|EventSource)\b`)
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

func (t Tree) displays() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		display := brickPath + "/display"
		for _, file := range t.files(display, isScript) {
			raw, _ := fs.ReadFile(t.FS, file)
			if said := fetches.FindString(string(raw)); said != "" {
				v = append(v, fmt.Sprintf("%s: says %s: a display never fetches; it draws the document it is given, and a host does the asking", file, said))
			}
			for _, spec := range t.scriptImports(file) {
				if !strings.HasPrefix(spec, display+"/") && t.zoneOf(spec) != "ui" && spec != scriptAPI {
					v = append(v, fmt.Sprintf("%s: imports %s: a display imports its own files, the generated types of its contract, the API (%s) and ui", file, spec, scriptAPI))
				}
			}
		}
	}
	return v
}

// value: the folders that host a display: the source of the `web` of a brick, and of the window of a program.
func (t Tree) hostFolders() []string {
	var hosts []string
	for _, brickPath := range t.brickPaths() {
		for _, name := range []string{"web/src", "window/src"} {
			if _, err := fs.Stat(t.FS, brickPath+"/"+name); err == nil {
				hosts = append(hosts, brickPath+"/"+name)
			}
		}
	}
	return hosts
}

func (t Tree) hosts() []string {
	var v []string
	for _, host := range t.hostFolders() {
		for _, file := range t.files(host, isScript) {
			for _, spec := range t.scriptImports(file) {
				inside := strings.TrimPrefix(spec, t.brickOf(spec)+"/")
				test := strings.Contains(file, ".test.") && spec == "vitest"
				if !strings.HasPrefix(spec, host+"/") && !strings.HasPrefix(inside, "display/") && !strings.HasPrefix(spec, "node:") && t.zoneOf(spec) != "ui" && spec != scriptAPI && !test {
					v = append(v, fmt.Sprintf("%s: imports %s: a host holds no rule; it imports a display, the API, ui, its own files, and what the runtime gives it to ask with", file, spec))
				}
			}
		}
	}
	return v
}

func (t Tree) scriptLayers() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		source := brickPath + "/package/src"
		for _, file := range t.files(source, isScript) {
			if strings.Contains(file, ".test.") {
				continue
			}
			dir := strings.TrimPrefix(strings.TrimPrefix(path.Dir(file), source), "/")
			if dir == "" {
				dir = "."
			}
			layer := layerOf(dir)
			if layer < 0 {
				v = append(v, file+": in no layer of the brick")
				continue
			}
			for _, spec := range t.scriptImports(file) {
				within, own := strings.CutPrefix(path.Dir(spec), source)
				target := strings.TrimPrefix(within, "/")
				if target == "" {
					target = "."
				}
				if own && layerOf(target) > layer {
					v = append(v, fmt.Sprintf("%s: imports %s: a layer imports only the layers before it (%s)", file, target, "contract <- domain <- application <- infrastructure <- composition"))
				}
			}
			raw, _ := fs.ReadFile(t.FS, file)
			if said := regexp.MustCompile(`['"]node:(fs|net|http|child_process)[^'"]*['"]`).FindString(string(raw)); said != "" && layer <= domainLayer {
				v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain do no I/O; what needs the world is a port of the application, filled by an adapter", file, strings.Trim(said, `'"`)))
			}
		}
	}
	return v
}

func (t Tree) apart() []string {
	var v []string
	for _, file := range t.goFiles() {
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			first, _, _ := strings.Cut(imported, "/")
			_, listed := libraries[imported]
			allowed := listed && strings.HasPrefix(file, t.Product.Laws+"/") ||
				slices.ContainsFunc(libraries[imported], func(place string) bool { return strings.HasPrefix(file, place+"/") })
			switch {
			case strings.HasPrefix(imported, "unreadable: "):
				v = append(v, file+": "+imported)
			case isLocal && t.zoneOf(inside) == "":
				v = append(v, fmt.Sprintf("%s: imports %s, which is not the skeleton", file, imported))
			case !isLocal && strings.Contains(first, ".") && !allowed:
				v = append(v, fmt.Sprintf("%s: imports %s, a library the skeleton does not list for it", file, imported))
			}
		}
	}
	module, _ := fs.ReadFile(t.FS, "go.mod")
	for _, line := range strings.Split(string(module), "\n") {
		for i, word := range strings.Fields(line) {
			_, listed := libraries[word]
			if i == 0 && word == "replace" || strings.Contains(word, "/") && !strings.HasPrefix(word, "//") && !listed {
				v = append(v, "go.mod: "+strings.TrimSpace(line)+": the module requires the listed libraries alone, and replaces none")
				break
			}
		}
	}
	return v
}

var unspoken = regexp.MustCompile(`(?i)\b(legacy|today|todays|migrat\w*|station)\b`)

func (t Tree) silent() []string {
	var v []string
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		raw, _ := fs.ReadFile(t.FS, file)
		if said := unspoken.FindString(string(raw)); said != "" {
			v = append(v, fmt.Sprintf("%s: says %q, and the skeleton never points back", file, said))
		}
	}
	outside := t.files("docs", func(string) bool { return true })
	for _, entry := range t.entries(".") {
		if !entry.IsDir() && entry.Name() != toolchain {
			outside = append(outside, entry.Name())
		}
	}
	for _, file := range slices.Concat(t.zoneFiles(func(string) bool { return true }), outside) {
		raw, _ := fs.ReadFile(t.FS, file)
		if strings.Contains(string(raw), Legacy) {
			v = append(v, fmt.Sprintf("%s: names %s: nothing outside the folder of what is replaced imports it or points to it", file, Legacy))
		}
	}
	return v
}

func (t Tree) owners() []string {
	var v []string
	owner := map[string]string{}
	for _, origin := range t.Origins {
		p := origin.Path
		_, err := fs.Stat(t.FS, p)
		_, isZone := t.Zones[origin.Destination]
		_, isBrick := t.Bricks[origin.Destination]
		// invariant: an extension may be a destination before it is born: its folder is all it takes.
		isBrick = isBrick || t.Zones[path.Dir(origin.Destination)].Extensions
		switch other, taken := owner[p]; {
		case taken:
			v = append(v, fmt.Sprintf("%s: %s is listed twice, for %s and for %s", Migration, p, other, origin.Destination))
		case p != path.Clean(p) || !fs.ValidPath(p) || t.brickOf(p) != "" || strings.HasPrefix(p+"/", t.Product.Laws+"/"):
			v = append(v, fmt.Sprintf("%s: %s is not a path outside the skeleton, from the root", Migration, p))
		case err != nil && !strings.HasPrefix(p, "@"):
			v = append(v, fmt.Sprintf("%s: %s does not exist", Migration, p))
		case !isZone && !isBrick && origin.Destination != "deleted" && origin.Destination != "unplaced":
			v = append(v, fmt.Sprintf("%s: %s goes to %s, which is no brick, no zone, and neither `deleted` nor `unplaced`", Migration, p, origin.Destination))
		}
		owner[p] = origin.Destination
	}
	return v
}

func layerOf(dir string) int {
	for i, layer := range layers {
		if dir == layer || layer != "." && strings.HasPrefix(dir, layer+"/") {
			return i
		}
	}
	return -1
}

// value: the adapter a folder of the infrastructure layer belongs to.
func adapter(dir string) string {
	inside, found := strings.CutPrefix(dir, "internal/infrastructure/")
	if !found {
		return ""
	}
	name, _, _ := strings.Cut(inside, "/")
	return name
}
