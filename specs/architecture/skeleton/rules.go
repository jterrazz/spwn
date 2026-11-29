package skeleton

import (
	"fmt"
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
	{"zones import downward only", "core <- primitives <- spaces/machine <- spaces/agent <- spaces/os <- apps, with ui and store below every space", Tree.zoneOrder},
	{"a primitive needs no brick", "a primitive stands alone: it can be used, and judged, with nothing else of the product", Tree.standalone},
	{"no cycle of needs", "every brick can be built, proved and read before the bricks that need it", Tree.acyclic},
	{"one noun, one owner", "a call, a slot and a store kind are answered by exactly one brick", Tree.nouns},
	{"a brick reaches another through its contract, and only if it needs it", "a brick can change everything behind its contract without breaking a neighbour, and its declaration tells the truth about what it depends on", Tree.throughContracts},
	{"layers import leftward only", "contract <- domain <- application <- infrastructure <- composition: a rule never depends on a technology", Tree.layers},
	{"a contract and a domain do no I/O", "what is true with nothing running stays true: no file, no network, no clock, no process", Tree.purity},
	{"a contract, a domain and an application speak the vocabulary of core", "the machinery that derives programs is for adapters, proofs and programs alone", Tree.vocabulary},
	{"only the composition root names an adapter", "a technology is swapped in one file, and the fake is linked by proofs alone", Tree.adapters},
	{"only a program names a filler", "what fills a slot is chosen in one place, the list of the program", Tree.fillers},
	{"a slot's owner never names what fills it", "a filler is added or removed with an empty diff in the brick that owns the slot", Tree.slots},
	{"a display never fetches", "a display draws the document it is given, so every host shows the same thing: it imports its own files, the generated types of its contract, and ui", Tree.displays},
	{"a host holds no rule", "a page of the web and a screen of the app are thin: a display, ui, and the asking", Tree.hosts},
	{"TypeScript keeps the same layers", "a brick reads the same in both languages: the same folder names, the same direction", Tree.scriptLayers},
	{"the store is entries, each declared", "everything installable by name is a folder and a manifest, of a kind the shelf lists", Tree.shelf},
	{"the skeleton imports nothing it replaces", "the new tree builds and is read with the old one deleted", Tree.apart},
	{"the skeleton never points back", "the new tree is read as if nothing came before it: the map of what it replaces lives outside it", Tree.silent},
	{"the migration map gives every path one owner", "what is replaced has exactly one destination, and the map cannot rot", Tree.owners},
}

var (
	states    = []string{"empty", "live"}
	languages = []string{"go", "typescript", "swift"}
	rings     = []string{"vocabulary", "machinery"}
	// value: the names a brick's folder may hold, and nothing else.
	facets = []string{"README.md", "brick.yaml", "contract", "internal", "composition.go", "specs", "skill", "display", "web", "package"}
	// value: the layers of a brick, each importing only the ones before it.
	layers = []string{"contract", "internal/domain", "internal/application", "internal/infrastructure", ".", "specs"}
	// value: the libraries the module may require, and the one place that imports each.
	// invariant: the folder of these rules may import each of them too.
	libraries = map[string][]string{"go.yaml.in/yaml/v3": {"primitives/store", "spaces/machine/settings/internal/infrastructure/files"}}
	// value: what the standard library reaches the world through, closed to a contract and a domain.
	impure = []string{"os", "os/exec", "os/signal", "net", "net/http", "io/fs", "time", "math/rand", "math/rand/v2", "syscall"}
)

const (
	domainLayer         = 1
	applicationLayer    = 2
	infrastructureLayer = 3
	compositionLayer    = 4
	specsLayer          = 5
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
		if brick.Name != path.Base(brickPath) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: declares the brick %q", brickPath, brick.Name))
		}
		if !slices.Contains(states, brick.State) || !slices.Contains(languages, brick.Language) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: state %q or language %q is not one of %v and %v", brickPath, brick.State, brick.Language, states, languages))
		}
		if (brick.Zone == "core") != slices.Contains(rings, brick.Ring) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: a brick of core, and only one, declares its ring, one of %v", brickPath, rings))
		}
		v = append(v, t.readme(brickPath, brick.Name, brick.Purpose, brick.State == "live" && brick.Zone != "core")...)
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

func (t Tree) anatomy() []string {
	var v []string
	parents := map[string]bool{}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, entry := range t.entries(zonePath) {
			name := entry.Name()
			_, isBrick := t.Bricks[zonePath+"/"+name]
			if !isBrick && name != "README.md" && name != "zone.yaml" && !slices.Contains(zone.Holds, name) && !slices.Contains(zone.Kinds, name) && !t.replaced(zonePath+"/"+name) {
				v = append(v, fmt.Sprintf("%s/%s: neither a brick nor a name its zone declares", zonePath, name))
			}
		}
		if parent := path.Dir(zonePath); parent != "." && !parents[parent] {
			parents[parent] = true
			for _, entry := range t.entries(parent) {
				if _, isZone := t.Zones[parent+"/"+entry.Name()]; !isZone {
					v = append(v, fmt.Sprintf("%s/%s: sits among zones and is not one", parent, entry.Name()))
				}
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, entry := range t.entries(brickPath) {
			name := entry.Name()
			known := slices.Contains(facets, name)
			switch brick.Zone {
			case "core":
				known = name == "README.md" || name == "brick.yaml" || !entry.IsDir() && isGo(name)
			case "apps":
				known = name == "README.md" || name == "brick.yaml" || name == "composition" || name == "screens" || name == "specs" || slices.Contains(brick.Programs, name)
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
	for _, entry := range t.entries(Legacy) {
		if !slices.Contains([]string{"README.md", path.Base(Migration), "move.sh"}, entry.Name()) {
			v = append(v, Legacy+"/"+entry.Name()+": the folder holds its README, the migration map and the script of the move, nothing else, until the quiet window")
		}
	}
	return v
}

func (t Tree) emptiness() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		switch held := t.files(brickPath, func(string) bool { return true }); brick.State {
		case "empty":
			for _, name := range held {
				if name != brickPath+"/README.md" && name != brickPath+"/brick.yaml" {
					v = append(v, name+": inside a brick declared empty")
				}
			}
			if len(brick.Publishes.Calls)+len(brick.Publishes.Slots)+len(brick.Fills) > 0 {
				v = append(v, brickPath+"/brick.yaml: an empty brick publishes and fills nothing yet")
			}
		case "live":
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
	return v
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
	slots := map[string]bool{}
	for _, brick := range t.Bricks {
		for _, slot := range brick.Publishes.Slots {
			slots[brick.Name+"."+slot] = true
		}
	}
	keys := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		for _, fill := range t.Bricks[brickPath].Fills {
			if !slots[fill.Slot] {
				v = append(v, fmt.Sprintf("%s/brick.yaml: fills %s, a slot no brick publishes", brickPath, fill.Slot))
			}
			if other, taken := keys[fill.Slot+" "+fill.Key]; taken {
				v = append(v, fmt.Sprintf("%s/brick.yaml: fills %s with the key %s, which %s already fills", brickPath, fill.Slot, fill.Key, other))
			}
			keys[fill.Slot+" "+fill.Key] = brickPath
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
			if !isLocal || home == "" || owner == "" || owner == home {
				continue
			}
			door := strings.TrimPrefix(strings.TrimPrefix(inside, owner), "/")
			switch target := t.Bricks[owner]; {
			case !slices.Contains(t.Bricks[home].Needs, owner):
				v = append(v, fmt.Sprintf("%s: imports %s, which %s/brick.yaml does not need", file, owner, home))
			case target.Zone != "core" && door == "" && t.Bricks[home].Zone != "apps":
				v = append(v, fmt.Sprintf("%s: imports the composition root of %s, which a program alone lists: a brick reaches another through its contract", file, owner))
			case target.Zone != "core" && door != "" && door != "contract":
				v = append(v, fmt.Sprintf("%s: imports %s/%s: a brick reaches another through its contract alone", file, owner, door))
			}
		}
	}
	return v
}

// value: the layered bricks: live, in Go, outside core and the programs.
func (t Tree) layered() []string {
	return slices.DeleteFunc(t.brickPaths(), func(brickPath string) bool {
		brick := t.Bricks[brickPath]
		return brick.State != "live" || brick.Language != "go" || brick.Zone == "core" || brick.Zone == "apps"
	})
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

func (t Tree) fillers() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		for _, fill := range brick.Fills {
			owner, _, _ := strings.Cut(fill.Slot, ".")
			for _, file := range t.zoneFiles(isGo) {
				raw, _ := fs.ReadFile(t.FS, file)
				home := t.brickOf(file)
				if home != brickPath && t.Bricks[home].Zone != "apps" && word(fill.Key).Match(raw) {
					v = append(v, fmt.Sprintf("%s: names %s, which fills %s: only a program names a filler", file, fill.Key, fill.Slot))
				}
			}
			if needed := slices.ContainsFunc(brick.Needs, func(need string) bool { return path.Base(need) == owner }); !needed {
				v = append(v, fmt.Sprintf("%s/brick.yaml: fills %s without needing the brick that publishes it", brickPath, fill.Slot))
			}
		}
	}
	return v
}

func word(key string) *regexp.Regexp {
	return regexp.MustCompile(`(^|[^a-z0-9-])` + regexp.QuoteMeta(key) + `($|[^a-z0-9-])`)
}

// value: the keys other bricks fill the slots of a brick with, by code. A key filled by data is the user's word,
// like the name of a machine: an example may say it.
func (t Tree) keysFor(brick Brick) []string {
	var keys []string
	for _, other := range t.Bricks {
		for _, fill := range other.Fills {
			if owner, _, _ := strings.Cut(fill.Slot, "."); owner == brick.Name {
				keys = append(keys, fill.Key)
			}
		}
	}
	return slices.Sorted(slices.Values(keys))
}

func (t Tree) slots() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if len(brick.Publishes.Slots) == 0 {
			continue
		}
		keys := t.keysFor(brick)
		for _, file := range t.files(brickPath, func(name string) bool {
			return layerOf(path.Dir(strings.TrimPrefix(name, brickPath+"/"))) != specsLayer
		}) {
			raw, _ := fs.ReadFile(t.FS, file)
			for _, key := range keys {
				if word(key).Match(raw) {
					v = append(v, fmt.Sprintf("%s: names %s, which fills a slot of %s: the owner of a slot dispatches by key and never names what fills it", file, key, brick.Name))
				}
			}
		}
	}
	return v
}

func (t Tree) entryPaths() []string {
	var entries []string
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			for _, entry := range t.entries(zonePath + "/" + kind) {
				entries = append(entries, zonePath+"/"+kind+"/"+entry.Name())
			}
		}
	}
	return entries
}

func (t Tree) shelf() []string {
	var v []string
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
				if !strings.HasPrefix(spec, display+"/") && t.zoneOf(spec) != "ui" {
					v = append(v, fmt.Sprintf("%s: imports %s: a display imports its own files, the generated types of its contract, and ui", file, spec))
				}
			}
		}
	}
	return v
}

// value: the folders that host a display: the source of the `web` of a brick, and the screens of a program.
func (t Tree) hostFolders() []string {
	var hosts []string
	for _, brickPath := range t.brickPaths() {
		for _, name := range []string{"web/src", "screens"} {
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
				if !strings.HasPrefix(spec, host+"/") && !strings.HasPrefix(inside, "display/") && !strings.HasPrefix(spec, "node:") && t.zoneOf(spec) != "ui" && !test {
					v = append(v, fmt.Sprintf("%s: imports %s: a host holds no rule; it imports a display, ui, its own files, and what the runtime gives it to ask with", file, spec))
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
		for _, origin := range t.Origins {
			if strings.Contains(origin.Path, "/") && !strings.HasPrefix(origin.Path, "@") && strings.Contains(string(raw), origin.Path) {
				v = append(v, fmt.Sprintf("%s: names %s, a path the skeleton replaces", file, origin.Path))
			}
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
