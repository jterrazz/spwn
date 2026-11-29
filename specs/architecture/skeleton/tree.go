package skeleton

import (
	"bytes"
	"errors"
	"fmt"
	"go/parser"
	"go/token"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"go.yaml.in/yaml/v3"
)

const (
	Module = "spwn.sh"
	// value: the one folder that holds the code the skeleton replaces, and the map of where each path of it goes.
	Legacy    = "__legacy__"
	Migration = Legacy + "/MIGRATION.md"
)

type Product struct {
	Product string   `yaml:"product"`
	Program string   `yaml:"program"`
	Zones   []string `yaml:"zones"`
	// value: the folder of these laws, which is the skeleton's and no zone.
	Laws  string `yaml:"laws"`
	Parts []Part `yaml:"parts"`
}

type Part struct {
	Name  string   `yaml:"name"`
	Space string   `yaml:"space"`
	State string   `yaml:"state"`
	Home  []string `yaml:"home"`
}

type Zone struct {
	Path    string   `yaml:"zone"`
	Purpose string   `yaml:"purpose"`
	Imports []string `yaml:"imports"`
	// value: a zone whose bricks need no brick of it.
	Standalone bool `yaml:"standalone"`
	// value: the folders of the zone that are no brick.
	Holds []string `yaml:"holds"`
	// value: the kinds of entry a zone of data shelves, each a folder of entries.
	Kinds []string `yaml:"kinds"`
	// value: the zone that is the API: one package at its root, and the folders it declares.
	API bool `yaml:"api"`
	// value: a zone whose folders are extensions, each declared by the `extension.yaml` its value generates; and the
	// one of them proofs may name, which no program lists.
	Extensions bool   `yaml:"extensions"`
	Specimen   string `yaml:"specimen"`
}

type Brick struct {
	Name     string   `yaml:"brick"`
	Purpose  string   `yaml:"purpose"`
	State    string   `yaml:"state"`
	Language string   `yaml:"language"`
	Ring     string   `yaml:"ring"`
	Programs []string `yaml:"programs"`
	Needs    []string `yaml:"needs"`
	// value: the brick that composes its zone: it links the bricks it needs whole, as a program does.
	Composes bool `yaml:"composes"`
	// value: the border as data: what the brick offers.
	Publishes Published `yaml:"publishes"`
	Path      string    `yaml:"-"`
	Zone      string    `yaml:"-"`
	// value: what an extension declares, read from its manifest: absent for a brick.
	Extension *Manifest `yaml:"-"`
}

type Published struct {
	Calls []string `yaml:"calls"`
}

// value: the `extension.yaml` of an extension, generated from its value.
type Manifest struct {
	Name     string   `yaml:"extension"`
	Summary  string   `yaml:"summary"`
	API      int      `yaml:"api"`
	Grants   []string `yaml:"grants"`
	Kinds    []string `yaml:"kinds"`
	Calls    []string `yaml:"calls"`
	Keys     []string `yaml:"keys"`
	Settings []string `yaml:"settings"`
	Tabs     []struct {
		ID      string `yaml:"id"`
		Title   string `yaml:"title"`
		Display string `yaml:"display"`
		Call    string `yaml:"call"`
	} `yaml:"tabs"`
	Checks        []string `yaml:"checks"`
	Configuration []string `yaml:"configuration"`
}

// value: every name an extension gives the program, which nothing but its own folder and the list of a program says.
func (m Manifest) Names() []string {
	names := slices.Concat([]string{m.Name}, m.Keys, m.Settings)
	for _, tab := range m.Tabs {
		names = append(names, tab.ID, tab.Display)
	}
	slices.Sort(names)
	return slices.Compact(names)
}

// value: one row of the migration map: a path of the code the skeleton replaces, and where it goes.
type Origin struct {
	Path        string
	Destination string
}

type Tree struct {
	FS      fs.FS
	Product Product
	Zones   map[string]Zone
	Bricks  map[string]Brick
	Origins []Origin
}

var row = regexp.MustCompile("(?m)^\\| `([^`]+)` +\\| `([^`]+)` +\\|$")

// invariant: the tree is read from its declarations alone: `product.yaml` lists the zones, a zone's `zone.yaml`
// declares it, a folder of a zone is a brick when it holds a `brick.yaml`, and every folder of the zone of
// extensions is one. What the skeleton replaces is known from the migration map alone, which sits outside every zone.
func Load(fsys fs.FS) (Tree, error) {
	t := Tree{FS: fsys, Zones: map[string]Zone{}, Bricks: map[string]Brick{}}
	if err := decode(fsys, "product.yaml", &t.Product); err != nil {
		return t, err
	}
	table, _ := fs.ReadFile(fsys, Migration)
	for _, cells := range row.FindAllStringSubmatch(string(table), -1) {
		t.Origins = append(t.Origins, Origin{Path: cells[1], Destination: cells[2]})
	}
	for _, zonePath := range t.Product.Zones {
		var zone Zone
		if err := decode(fsys, zonePath+"/zone.yaml", &zone); err != nil {
			return t, err
		}
		t.Zones[zonePath] = zone
		for _, entry := range t.entries(zonePath) {
			brick := Brick{Path: zonePath + "/" + entry.Name(), Zone: zonePath}
			if !entry.IsDir() || t.replaced(brick.Path) {
				continue
			}
			if zone.Extensions {
				manifest := Manifest{}
				if err := decode(fsys, brick.Path+"/extension.yaml", &manifest); err != nil && !errors.Is(err, fs.ErrNotExist) {
					return t, err
				}
				brick.Name, brick.Purpose, brick.State, brick.Language, brick.Extension = manifest.Name, manifest.Summary, "living", "go", &manifest
				brick.Publishes.Calls = manifest.Calls
				t.Bricks[brick.Path] = brick
				continue
			}
			if err := decode(fsys, brick.Path+"/brick.yaml", &brick); errors.Is(err, fs.ErrNotExist) {
				continue
			} else if err != nil {
				return t, err
			}
			t.Bricks[brick.Path] = brick
		}
	}
	return t, nil
}

func decode(fsys fs.FS, name string, into any) error {
	raw, err := fs.ReadFile(fsys, name)
	if err != nil {
		return err
	}
	decoder := yaml.NewDecoder(bytes.NewReader(raw))
	decoder.KnownFields(true)
	if err := decoder.Decode(into); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	return nil
}

func decodeLoose(raw []byte, into any) error {
	if len(raw) == 0 {
		return fs.ErrNotExist
	}
	return yaml.Unmarshal(raw, into)
}

// invariant: what a run leaves on a checkout is never judged: a dot name, a `node_modules`, a build's `dist`.
func artefact(name string) bool {
	base := path.Base(name)
	return strings.HasPrefix(base, ".") || base == "node_modules" || base == "dist"
}

func (t Tree) entries(dir string) []fs.DirEntry {
	entries, _ := fs.ReadDir(t.FS, dir)
	return slices.DeleteFunc(entries, func(entry fs.DirEntry) bool { return artefact(entry.Name()) })
}

func (t Tree) zonePaths() []string  { return slices.Sorted(maps.Keys(t.Zones)) }
func (t Tree) brickPaths() []string { return slices.Sorted(maps.Keys(t.Bricks)) }

// value: whether a path is, or is inside, a path the migration map lists.
func (t Tree) replaced(p string) bool {
	return slices.ContainsFunc(t.Origins, func(o Origin) bool { return strings.HasPrefix(p+"/", o.Path+"/") })
}

// value: the zone a path from the root is in, the folder of the laws standing for its own; empty outside the
// skeleton.
func (t Tree) zoneOf(p string) string {
	if t.replaced(p) {
		return ""
	}
	if strings.HasPrefix(p+"/", t.Product.Laws+"/") {
		return t.Product.Laws
	}
	for zonePath := range t.Zones {
		if strings.HasPrefix(p+"/", zonePath+"/") {
			return zonePath
		}
	}
	return ""
}

func (t Tree) brickOf(p string) string {
	for dir := p; dir != "." && dir != "/"; dir = path.Dir(dir) {
		if _, isBrick := t.Bricks[dir]; isBrick {
			return dir
		}
	}
	return ""
}

func (t Tree) files(dir string, keep func(name string) bool) []string {
	var files []string
	_ = fs.WalkDir(t.FS, dir, func(name string, entry fs.DirEntry, err error) error {
		switch {
		case err != nil:
		case entry.IsDir() && name != dir && (artefact(name) || t.replaced(name)):
			return fs.SkipDir
		case !entry.IsDir() && !artefact(name) && keep(name):
			files = append(files, name)
		}
		return nil
	})
	return files
}

func isGo(name string) bool { return strings.HasSuffix(name, ".go") }

func isCode(name string) bool {
	return slices.Contains([]string{".go", ".ts", ".tsx", ".swift"}, path.Ext(name))
}

// value: every file of the skeleton: these laws excepted, each zone and the product's declaration.
func (t Tree) zoneFiles(keep func(name string) bool) []string {
	var files []string
	for _, zonePath := range t.zonePaths() {
		files = append(files, t.files(zonePath, keep)...)
	}
	return files
}

func (t Tree) goFiles() []string {
	return append(t.zoneFiles(isGo), t.files(t.Product.Laws, isGo)...)
}

func (t Tree) imports(file string) []string {
	raw, err := fs.ReadFile(t.FS, file)
	if err != nil {
		return nil
	}
	parsed, err := parser.ParseFile(token.NewFileSet(), file, raw, parser.ImportsOnly)
	if err != nil {
		return []string{"unreadable: " + err.Error()}
	}
	imports := make([]string, 0, len(parsed.Imports))
	for _, spec := range parsed.Imports {
		if imported, err := strconv.Unquote(spec.Path.Value); err == nil {
			imports = append(imports, imported)
		}
	}
	return imports
}

// value: an import of this module as its path from the root.
func local(imported string) (string, bool) {
	return strings.CutPrefix(imported, Module+"/")
}
