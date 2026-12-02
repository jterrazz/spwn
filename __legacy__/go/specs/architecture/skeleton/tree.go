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
	Laws string `yaml:"laws"`
	// value: the one folder name the program keeps its files under, in each root the system gives it.
	Leaf string `yaml:"leaf"`
	// value: the folders of the root that are no zone: each folder of one that holds a `unit.yaml` is a unit.
	Beside []string `yaml:"beside"`
	// value: the units declared here, each by its path, because their folder is laid out by another law: the chapters
	// of the manual.
	Units []Unit `yaml:"units"`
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
	// value: the kinds of entry a zone of data holds, each a folder of entries.
	Kinds []Kind `yaml:"kinds"`
	// value: what the code of a source is: the effect a plugin holds beside its document.
	Effects *Effects `yaml:"effects"`
	// value: a zone that is an API: one flat folder of Go at its root, its committed surface, and the folders it
	// declares; and who placed it, when its home was a choice the owner has not confirmed.
	API       bool   `yaml:"api"`
	DecidedBy string `yaml:"decided-by"`
	// value: a zone whose folders are extensions, each declared by the `extension.yaml` its value generates; and the
	// one of them proofs may name, which no program lists.
	Extensions bool   `yaml:"extensions"`
	Specimen   string `yaml:"specimen"`
	// value: the zone that is the one program: its folder is the program itself, declared by its `program.yaml`.
	Program bool `yaml:"-"`
	// value: the space of the product a zone of the core is, one of the three; empty for a zone that is none.
	Space string `yaml:"space"`
	// value: `outline` for a zone that holds nothing yet, its README and its declaration excepted; absent otherwise.
	Status string `yaml:"status"`
}

// value: the declaration of the one program, its `program.yaml`: the name it answers to, its faces, each a folder of
// it, the bricks it composes and the zones it may import.
type Program struct {
	Name     string   `yaml:"program"`
	Purpose  string   `yaml:"purpose"`
	Status   string   `yaml:"status"`
	Language string   `yaml:"language"`
	Faces    []string `yaml:"faces"`
	Needs    []string `yaml:"needs"`
	Imports  []string `yaml:"imports"`
}

// value: the file a brick is declared by: the one of the program, or the one of every other brick.
func (b Brick) Declaration() string {
	if b.Path == b.Zone {
		return programFile
	}
	return "brick.yaml"
}

type Effects struct {
	Purpose   string `yaml:"purpose"`
	DecidedBy string `yaml:"decided-by"`
}

// value: one kind of entry of the source: its name, what an entry of it is, the unit that reads its entries.
type Kind struct {
	Name      string `yaml:"kind"`
	Purpose   string `yaml:"purpose"`
	Owner     string `yaml:"owner"`
	Status    string `yaml:"status"`
	DecidedBy string `yaml:"decided-by"`
}

func (z Zone) kind(name string) bool {
	return slices.ContainsFunc(z.Kinds, func(kind Kind) bool { return kind.Name == name })
}

// value: one face of a program: a folder of it, declared by its `face.yaml`.
type Face struct {
	Name      string `yaml:"face"`
	Purpose   string `yaml:"purpose"`
	Status    string `yaml:"status"`
	Language  string `yaml:"language"`
	DecidedBy string `yaml:"decided-by"`
	Path      string `yaml:"-"`
}

// value: one unit of a folder beside the zones, declared by its `unit.yaml`.
type Unit struct {
	Name      string `yaml:"unit"`
	Purpose   string `yaml:"purpose"`
	Status    string `yaml:"status"`
	DecidedBy string `yaml:"decided-by"`
	Path      string `yaml:"-"`
	// value: a unit the product declares itself, which holds no declaration of its own.
	Inline bool `yaml:"-"`
}

type Brick struct {
	Name     string `yaml:"brick"`
	Purpose  string `yaml:"purpose"`
	Status   string `yaml:"status"`
	Language string `yaml:"language"`
	Ring     string `yaml:"ring"`
	// value: the faces of a program, each a folder of it.
	Faces []string `yaml:"faces"`
	Needs []string `yaml:"needs"`
	// value: who placed the unit here, when its home was a choice the owner has not confirmed.
	DecidedBy string `yaml:"decided-by"`
	// value: the brick that composes its zone: it links the bricks it needs whole, as a program does.
	Composes bool `yaml:"composes"`
	// value: the border as data: what the brick offers.
	Publishes Published `yaml:"publishes"`
	Path      string    `yaml:"-"`
	Zone      string    `yaml:"-"`
	// value: what an extension declares, read from its manifest: absent for a brick.
	Extension *Manifest `yaml:"-"`
}

// value: what a brick offers, by name. A living brick is held to its calls by what its composition root answers; an
// outline says what it will offer.
type Published struct {
	Calls []string `yaml:"calls"`
	// value: the calls a living brick will give and does not answer yet, each by its name.
	Owed []string `yaml:"owed"`
	// value: the calls of the brick a paired Mac may reach; every other is answered to this Mac alone.
	Far []string `yaml:"far"`
	// value: the far calls whose declaration says, by `Here`, which inputs name a path of the Mac that answers; a paired
	// Mac is refused those inputs.
	Here []string `yaml:"here"`
	// value: the calls of the brick that change something, which a command can ask for the plan of.
	Plans []string `yaml:"plans"`
	// value: the calls that ask yes or no before they run, the ones that ask a name typed, the ones that answer for
	// every machine at once, the ones that answer again at each change, and the ones that need a person at a terminal.
	Confirms []string `yaml:"confirms"`
	Names    []string `yaml:"names"`
	Fans     []string `yaml:"fans"`
	Watches  []string `yaml:"watches"`
	Terminal []string `yaml:"terminal"`
	// value: what each call of the brick takes, one entry per call it declares, empty for a call that takes nothing:
	// the one source the options of its command and the fields of the desktop app are derived from.
	Inputs map[string][]Input `yaml:"inputs"`
	// value: the failures each call refuses with, by their codes: a failure belongs to the call that gives it, and a
	// typed action shows the ones of its own call.
	Refuses map[string][]string `yaml:"refuses"`
	// value: the question each call that asks says before it runs, one entry per call under `confirms` or `names`.
	Questions map[string]Question `yaml:"questions"`
	// value: what the brick keeps in the memory of the engine that only the owner can redo, each by its name.
	Records []string `yaml:"records"`
	// value: the calls of the brick no command reaches, each with who asks it instead.
	Uncommanded   map[string]string `yaml:"uncommanded"`
	Kinds         []string          `yaml:"kinds"`
	Keys          []string          `yaml:"keys"`
	Pages         []string          `yaml:"pages"`
	Checks        []string          `yaml:"checks"`
	Configuration []string          `yaml:"configuration"`
	// value: the two words a page replaced, read only to be refused.
	Tabs    []string `yaml:"tabs"`
	Glances []string `yaml:"glances"`
}

// value: every contribution of a declaration, each said with its concept, in the order of the API.
type contribution struct {
	concept string
	names   []string
}

func contributions(given ...contribution) string {
	var said []string
	for _, concept := range given {
		if len(concept.names) > 0 {
			said = append(said, concept.concept+": "+strings.Join(concept.names, ", "))
		}
	}
	return strings.Join(said, "; ")
}

func (b Brick) Contributes() string {
	if m := b.Extension; m != nil {
		pages := make([]string, len(m.Pages))
		for i, shown := range m.Pages {
			pages[i] = shown.ID
		}
		return contributions(
			contribution{"grants", m.Grants}, contribution{"kinds", m.Kinds}, contribution{"calls", m.Calls}, contribution{"keys", m.Keys},
			contribution{"pages", pages}, contribution{"checks", m.Checks}, contribution{"jobs", m.Jobs},
			contribution{"histories", m.Histories}, contribution{"configuration", m.Configuration}, contribution{"awaits", m.Awaits},
		)
	}
	p := b.Publishes
	return contributions(
		contribution{"kinds", p.Kinds}, contribution{"calls", p.Calls}, contribution{"keys", p.Keys}, contribution{"pages", p.Pages},
		contribution{"checks", p.Checks}, contribution{"configuration", p.Configuration},
	)
}

// value: the `extension.yaml` of an extension, generated from its value.
type Manifest struct {
	Name    string `yaml:"extension"`
	Summary string `yaml:"summary"`
	API     int    `yaml:"api"`
	Status  string `yaml:"status"`
	// value: the space the extension adds a capability to.
	Space string `yaml:"space"`
	// value: the extension is off for a machine until it is turned on there.
	Opt bool `yaml:"opt"`
	// value: what an outline will give that no concept of the API holds yet, each in a few words.
	Awaits []string `yaml:"awaits"`
	Grants []string `yaml:"grants"`
	Kinds  []string `yaml:"kinds"`
	Calls  []string `yaml:"calls"`
	// value: how the command line offers each call the extension gives or owes, one entry per call.
	Commands      []Offer  `yaml:"commands"`
	Keys          []string `yaml:"keys"`
	Pages         []Shown  `yaml:"pages"`
	Checks        []string `yaml:"checks"`
	Jobs          []string `yaml:"jobs"`
	Histories     []string `yaml:"histories"`
	Configuration []string `yaml:"configuration"`
	// value: the two words a page replaced, read only to be refused.
	Tabs    []any `yaml:"tabs"`
	Glances []any `yaml:"glances"`
}

// value: what a manifest says of one page: the call that answers it, the pattern it is laid out in, and who draws
// its body, blocks or the code of that name; whether it says a line where it is not open; and the icon and the place
// it is listed under in the tree.
type Shown struct {
	ID      string `yaml:"id"`
	Title   string `yaml:"title"`
	Pattern string `yaml:"pattern"`
	Call    string `yaml:"call"`
	Blocks  bool   `yaml:"blocks"`
	Code    string `yaml:"code"`
	Brief   bool   `yaml:"brief"`
	Icon    string `yaml:"icon"`
	Order   int    `yaml:"order"`
}

// value: what a manifest says of one command: the call it is, what it acts on, and the marks the command line reads
// its options and its refusals from.
type Offer struct {
	Call     string `yaml:"call"`
	On       string `yaml:"on"`
	Bare     bool   `yaml:"bare"`
	Far      bool   `yaml:"far"`
	Plans    bool   `yaml:"plans"`
	Confirms bool   `yaml:"confirms"`
	Names    bool   `yaml:"names"`
	Fans     bool   `yaml:"fans"`
	Watches  bool   `yaml:"watches"`
	Terminal bool   `yaml:"terminal"`
	Owed     bool   `yaml:"owed"`
	// value: what the call takes; absent for a call that takes nothing.
	Inputs []Input `yaml:"inputs"`
	// value: the failures the call refuses with, each by its code: written for every call, and empty for one that
	// refuses with nothing of its own. Absent is a call that does not say.
	Refuses *[]string `yaml:"refuses"`
	// value: the question the call says before it runs, when it asks.
	Question *Question `yaml:"question"`
}

// value: what a call that asks says before it runs, as its declaration writes it: its question, what the call does in
// one sentence, and what is lost once it ran.
type Question struct {
	Title  string `yaml:"title"`
	Detail string `yaml:"detail"`
	Loses  string `yaml:"loses"`
}

// value: one thing a call takes, as its declaration says it: its name, where it is written on the command line, and
// what it holds. It holds a name the list of a noun answers (`of`), a value of a kind (`takes`), or one word among a
// few (`among`); a switch holds nothing.
type Input struct {
	Name  string   `yaml:"name"`
	As    string   `yaml:"as"`
	Of    string   `yaml:"of"`
	Takes string   `yaml:"takes"`
	Among []string `yaml:"among"`
	// value: the call is refused without it.
	Required bool `yaml:"required"`
	// value: it is given as many times as there are things to name.
	Many bool `yaml:"many"`
	// value: a living call is declared with it and does not read it yet.
	Owed bool `yaml:"owed"`
	// value: it names what the call acts on: the thing a typed action is made on, and the name a call marked `names`
	// asks to be typed again.
	Subject bool `yaml:"subject"`
	// value: what it holds when nothing is given, as it would be typed.
	Default string `yaml:"default"`
	// value: the one small letter an option is also written by, `-m` for `m`; none for most.
	Short string `yaml:"short"`
	// value: the options of the same call it is never given with.
	Without []string `yaml:"without"`
	// value: the document a `json` value is, by the name its unit describes it under.
	Shape string `yaml:"shape"`
	// value: what a text is held to, by the name of its grammar.
	Grammar string `yaml:"grammar"`
}

// value: every name an extension gives the program, which nothing but its own folder and the list of a program says.
func (m Manifest) Names() []string {
	names := slices.Concat([]string{m.Name}, m.Keys)
	for _, shown := range m.Pages {
		names = append(names, shown.ID, shown.Code)
	}
	names = slices.DeleteFunc(names, func(name string) bool { return name == "" })
	slices.Sort(names)
	return slices.Compact(names)
}

// value: one row of the migration map: a path of the code the skeleton replaces, and where it goes.
type Origin struct {
	Path        string
	Destination string
	// value: why, in a few words: owed by a path that is deleted, and by one whose destination is not obvious.
	Because string
}

type Tree struct {
	FS      fs.FS
	Product Product
	Zones   map[string]Zone
	Bricks  map[string]Brick
	Faces   map[string]Face
	Units   map[string]Unit
	Origins []Origin
	// value: the run on fake systems a fixture hands in place of each document's own, so a case that claims an effect
	// is judged on a tree written for the proof: it points at no run when the fixture hands none, and is nil for the
	// repository, whose documents are judged by their own.
	Effects *func(document []byte) error
	// value: the commits a rule of the history judges, oldest last; none for the repository read as it stands, and the
	// ones the gate hands from its range.
	History []Commit
}

var row = regexp.MustCompile("(?m)^\\| `([^`]+)` +\\| `([^`]+)` +\\| ([^|\n]*)\\|$")

// invariant: the tree is read from its declarations alone: `product.yaml` lists the zones, a zone's `zone.yaml`
// declares it, a folder of a zone is a brick when it holds a `brick.yaml`, and every folder of the zone of
// extensions is one. The one program is a zone and its only brick at once: its folder holds a `program.yaml`. What the skeleton replaces is known from the migration map alone, which sits outside every zone.
func Load(fsys fs.FS) (Tree, error) {
	t := Tree{FS: fsys, Zones: map[string]Zone{}, Bricks: map[string]Brick{}, Faces: map[string]Face{}, Units: map[string]Unit{}}
	if err := decode(fsys, "product.yaml", &t.Product); err != nil {
		return t, err
	}
	table, _ := fs.ReadFile(fsys, Migration)
	for _, cells := range row.FindAllStringSubmatch(string(table), -1) {
		t.Origins = append(t.Origins, Origin{Path: cells[1], Destination: cells[2], Because: strings.TrimSpace(cells[3])})
	}
	for _, unit := range t.Product.Units {
		unit.Path, unit.Name, unit.Inline = unit.Name, path.Base(unit.Name), true
		t.Units[unit.Path] = unit
	}
	for _, folder := range t.Product.Beside {
		for _, entry := range t.entries(folder) {
			unit := Unit{Path: folder + "/" + entry.Name()}
			if !entry.IsDir() {
				continue
			}
			if err := decode(fsys, unit.Path+"/unit.yaml", &unit); errors.Is(err, fs.ErrNotExist) {
				continue
			} else if err != nil {
				return t, err
			}
			t.Units[unit.Path] = unit
		}
	}
	for _, zonePath := range t.Product.Zones {
		var zone Zone
		err := decode(fsys, zonePath+"/zone.yaml", &zone)
		if errors.Is(err, fs.ErrNotExist) {
			var program Program
			if err := decode(fsys, zonePath+"/"+programFile, &program); err != nil {
				return t, err
			}
			zone = Zone{Path: zonePath, Purpose: program.Purpose, Imports: program.Imports, Program: true}
			t.Bricks[zonePath] = Brick{Name: program.Name, Purpose: program.Purpose, Status: program.Status, Language: program.Language, Faces: program.Faces, Needs: program.Needs, Path: zonePath, Zone: zonePath}
			for _, name := range program.Faces {
				face := Face{Path: zonePath + "/" + name}
				if err := decode(fsys, face.Path+"/face.yaml", &face); err != nil && !errors.Is(err, fs.ErrNotExist) {
					return t, err
				}
				t.Faces[face.Path] = face
			}
		} else if err != nil {
			return t, err
		}
		t.Zones[zonePath] = zone
		if zone.Program {
			continue
		}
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
				brick.Name, brick.Purpose, brick.Status, brick.Language, brick.Extension = manifest.Name, manifest.Summary, manifest.Status, "go", &manifest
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
			for _, name := range brick.Faces {
				face := Face{Path: brick.Path + "/" + name}
				if err := decode(fsys, face.Path+"/face.yaml", &face); err != nil && !errors.Is(err, fs.ErrNotExist) {
					return t, err
				}
				t.Faces[face.Path] = face
			}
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

func (t Tree) hostPaths() []string  { return slices.Sorted(maps.Keys(t.Faces)) }
func (t Tree) unitPaths() []string  { return slices.Sorted(maps.Keys(t.Units)) }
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
	return slices.Contains([]string{".go", ".ts", ".tsx", ".swift", ".rs"}, path.Ext(name))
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
