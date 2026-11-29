package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
)

var (
	states    = []string{"empty", "live"}
	languages = []string{"go", "typescript", "swift"}
	rings     = []string{"vocabulary", "machinery"}
	// value: the names a brick's folder may hold, and nothing else.
	facets = []string{"README.md", "brick.yaml", "contract", "internal", "composition.go", "specs", "skill", "display", "web", "package", "decisions"}
	// value: the layers of a brick, each importing only the ones before it.
	layers = []string{"contract", "internal/domain", "internal/application", "internal/infrastructure", ".", "specs"}
	// value: the libraries the module may require, which these laws alone import.
	libraries = []string{"go.yaml.in/yaml/v3"}
	// value: what the standard library reaches the world through, closed to a contract and a domain.
	impure = []string{"os", "os/exec", "os/signal", "net", "net/http", "io/fs", "time", "math/rand", "math/rand/v2", "syscall"}
)

const (
	domainLayer         = 1
	applicationLayer    = 2
	infrastructureLayer = 3
	specsLayer          = 5
)

// invariant: SHAPE. A zone and a brick are a README that opens with the title and the one sentence of the purpose,
// a declaration, and only names the declaration or the anatomy knows.
func (t Tree) Shape() []string {
	var v []string
	parents := map[string]bool{}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		if zone.Path != zonePath {
			v = append(v, fmt.Sprintf("%s/zone.yaml: declares the zone %q", zonePath, zone.Path))
		}
		v = append(v, t.readme(zonePath, zonePath, zone.Purpose, false)...)
		for _, entry := range t.entries(zonePath) {
			name := entry.Name()
			_, isBrick := t.Bricks[zonePath+"/"+name]
			if !isBrick && name != "README.md" && name != "zone.yaml" && !slices.Contains(zone.Beside, name) && !slices.Contains(zone.Holds, name) {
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
		if brick.Name != path.Base(brickPath) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: declares the brick %q", brickPath, brick.Name))
		}
		if !slices.Contains(states, brick.State) || !slices.Contains(languages, brick.Language) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: state %q or language %q is not one of %v and %v", brickPath, brick.State, brick.Language, states, languages))
		}
		if (brick.Zone == "core") != slices.Contains(rings, brick.Ring) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: a brick of core, and only one, declares its ring, one of %v", brickPath, rings))
		}
		v = append(v, t.readme(brickPath, brick.Name, brick.Purpose, brick.State == "empty")...)
		for _, entry := range t.entries(brickPath) {
			if !anatomy(brick, entry) {
				v = append(v, fmt.Sprintf("%s/%s: not a name of the anatomy", brickPath, entry.Name()))
			}
		}
		for _, entry := range t.entries(brickPath + "/internal") {
			if !slices.Contains(layers, "internal/"+entry.Name()) {
				v = append(v, fmt.Sprintf("%s/internal/%s: not a layer", brickPath, entry.Name()))
			}
		}
	}
	if _, err := fs.Stat(t.FS, t.Product.Laws+"/README.md"); err != nil {
		v = append(v, "product.yaml: the laws live in "+t.Product.Laws+", which holds no README")
	}
	if legacy := t.entries(t.Product.Legacy); len(legacy) != 1 || legacy[0].Name() != "README.md" {
		v = append(v, t.Product.Legacy+": holds a README and nothing else until the quiet window")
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

func (t Tree) readme(dir, title, purpose string, whole bool) []string {
	var v []string
	if end := strings.TrimSuffix(purpose, "."); purpose == "" || end == purpose || strings.ContainsAny(end, "\n?!") || strings.Contains(end, ". ") {
		v = append(v, dir+": its purpose is not one sentence")
	}
	raw, _ := fs.ReadFile(t.FS, dir+"/README.md")
	opening := "# " + title + "\n\n" + purpose + "\n"
	if whole && string(raw) != opening || !strings.HasPrefix(string(raw), opening) {
		v = append(v, dir+"/README.md: is not its title and its purpose, word for word")
	}
	return v
}

func anatomy(brick Brick, entry fs.DirEntry) bool {
	name := entry.Name()
	switch {
	case name == "README.md" || name == "brick.yaml":
		return true
	case brick.Zone == "core":
		return !entry.IsDir() && isGo(name)
	case brick.Zone == "apps":
		return entry.IsDir() && (name == "composition" || slices.Contains(brick.Programs, name))
	}
	return slices.Contains(facets, name)
}

// invariant: EMPTY IS EMPTY. A brick declared empty holds its README and its declaration; code entering it flips
// its state in a pull request a person reads. A brick declared live holds code.
func (t Tree) Empty() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		switch held := t.files(brickPath, func(string) bool { return true }); t.Bricks[brickPath].State {
		case "empty":
			for _, name := range held {
				if name != brickPath+"/README.md" && name != brickPath+"/brick.yaml" {
					v = append(v, name+": inside a brick declared empty")
				}
			}
		case "live":
			if !slices.ContainsFunc(held, isCode) {
				v = append(v, brickPath+": declared live, and holds no code")
			}
		}
	}
	return v
}

// invariant: BORDERS. A need names a brick, of the same zone or of a zone its zone imports; a brick of a standalone
// zone needs no brick of it; no need comes back to its brick; code imports only the bricks its declaration needs;
// and one name is one brick, since a call is named `<brick>.<verb>`.
func (t Tree) Borders() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		for _, imported := range t.Zones[zonePath].Imports {
			if _, isZone := t.Zones[imported]; !isZone || imported == zonePath {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, which is no other zone", zonePath, imported))
			}
		}
	}
	named := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		brick, zone := t.Bricks[brickPath], t.Zones[t.Bricks[brickPath].Zone]
		if other, taken := named[brick.Name]; taken {
			v = append(v, fmt.Sprintf("%s: %s already has that name", brickPath, other))
		}
		named[brick.Name] = brickPath
		for _, need := range brick.Needs {
			target, isBrick := t.Bricks[need]
			switch {
			case !isBrick || need == brickPath:
				v = append(v, fmt.Sprintf("%s: needs %s, which is no other brick", brickPath, need))
			case target.Zone == brick.Zone && zone.Standalone:
				v = append(v, fmt.Sprintf("%s: needs %s, and a brick of %s needs no brick of it", brickPath, need, brick.Zone))
			case target.Zone != brick.Zone && !slices.Contains(zone.Imports, target.Zone):
				v = append(v, fmt.Sprintf("%s: needs %s, of a zone that %s does not import", brickPath, need, brick.Zone))
			}
		}
		if loop := t.cycle(brickPath, []string{brickPath}); loop != nil {
			v = append(v, "a cycle of needs: "+strings.Join(loop, " -> "))
		}
	}
	for _, file := range t.goFiles() {
		home := t.brickOf(file)
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			if owner := t.brickOf(inside); isLocal && home != "" && owner != "" && owner != home && !slices.Contains(t.Bricks[home].Needs, owner) {
				v = append(v, fmt.Sprintf("%s: imports %s, which %s/brick.yaml does not need", file, owner, home))
			}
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

// invariant: APART. The skeleton never imports today's trees: its code imports the standard library, the skeleton,
// and the libraries listed here for the zone that may; its module requires those libraries alone and replaces none.
func (t Tree) Apart() []string {
	var v []string
	for _, file := range t.goFiles() {
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			first, _, _ := strings.Cut(imported, "/")
			switch {
			case isLocal && t.zoneOf(inside) == "":
				v = append(v, fmt.Sprintf("%s: imports %s, which is not the skeleton", file, imported))
			case !isLocal && strings.Contains(first, ".") && !(slices.Contains(libraries, imported) && t.zoneOf(file) == t.Product.Laws):
				v = append(v, fmt.Sprintf("%s: imports %s, a library the skeleton does not list for it", file, imported))
			case strings.HasPrefix(imported, "unreadable: "):
				v = append(v, file+": "+imported)
			}
		}
	}
	module, _ := fs.ReadFile(t.FS, "go.mod")
	for _, line := range strings.Split(string(module), "\n") {
		for i, word := range strings.Fields(line) {
			listed := slices.Contains(libraries, word)
			if i == 0 && word == "replace" || strings.Contains(word, "/") && !strings.HasPrefix(word, "//") && !listed {
				v = append(v, "go.mod: "+strings.TrimSpace(line)+": the module requires the listed libraries alone, and replaces none")
				break
			}
		}
	}
	return v
}

// invariant: OWNERS. Every path a declaration lists under `today:` exists, is today's code and never the skeleton,
// and is listed once: what migrates has exactly one destination. A path inside another belongs to the longer one.
func (t Tree) Owners() []string {
	var v []string
	owner := map[string]string{}
	claim := func(holder string, today []string) {
		for _, p := range today {
			_, err := fs.Stat(t.FS, p)
			switch other, taken := owner[p]; {
			case taken:
				v = append(v, fmt.Sprintf("%s: today: %s already migrates into %s", holder, p, other))
			case p != path.Clean(p) || !fs.ValidPath(p) || t.zoneOf(p) != "":
				v = append(v, fmt.Sprintf("%s: today: %s is not a path of today's code, from the root", holder, p))
			case err != nil:
				v = append(v, fmt.Sprintf("%s: today: %s does not exist", holder, p))
			}
			owner[p] = holder
		}
	}
	for _, zonePath := range t.zonePaths() {
		claim(zonePath, t.Zones[zonePath].Today)
	}
	for _, brickPath := range t.brickPaths() {
		claim(brickPath, t.Bricks[brickPath].Today)
	}
	return v
}

// invariant: LAYOUT. Inside a live brick of Go, `contract <- domain <- application <- infrastructure <- composition`,
// each importing only leftward, and its specs anything. A contract and a domain are pure; a contract, a domain and
// an application speak core's vocabulary, never its machinery; an adapter never imports another; the fake is linked
// by proofs alone.
func (t Tree) Layout() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.State != "live" || brick.Language != "go" || brick.Zone == "core" || brick.Zone == "apps" {
			continue
		}
		for _, file := range t.files(brickPath, isGo) {
			dir := path.Dir(strings.TrimPrefix(file, brickPath+"/"))
			layer := layerOf(dir)
			if layer < 0 {
				v = append(v, file+": in no layer of the brick")
				continue
			}
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				within, isOwn := strings.CutPrefix(inside+"/", brickPath+"/")
				within = orRoot(strings.TrimSuffix(within, "/"))
				switch {
				case isLocal && isOwn && layerOf(within) > layer:
					v = append(v, fmt.Sprintf("%s: imports %s: a layer imports only the layers before it", file, within))
				case isLocal && isOwn && layer == infrastructureLayer && layerOf(within) == infrastructureLayer && adapter(within) != adapter(dir):
					v = append(v, fmt.Sprintf("%s: imports %s: an adapter never imports another", file, within))
				case isLocal && isOwn && adapter(within) == "fake" && adapter(dir) != "fake" && layer != specsLayer && !strings.HasSuffix(file, "_test.go"):
					v = append(v, fmt.Sprintf("%s: imports %s: the fake is linked by proofs alone", file, within))
				case isLocal && layer <= applicationLayer && t.Bricks[t.brickOf(inside)].Ring == "machinery":
					v = append(v, fmt.Sprintf("%s: imports %s: a contract, a domain and an application speak core's vocabulary, never its machinery", file, inside))
				case layer <= domainLayer && slices.Contains(impure, imported):
					v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain are pure", file, imported))
				}
			}
		}
	}
	return v
}

func orRoot(dir string) string {
	if dir == "" {
		return "."
	}
	return dir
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
