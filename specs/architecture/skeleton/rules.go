package skeleton

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/kernel/schema"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems"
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
	{"an outline is its README and its declaration, a living unit holds code", "code enters a unit in a pull request that flips its status, never unseen", Tree.emptiness},
	{"zones import downward only", "core/kernel <- core/extension <- core/engine <- core/machine <- core/agent <- core/os <- app; a primitive sees the kernel alone, an extension the API of extensions alone, the store the plugin API alone, and ui sees nothing", Tree.zoneOrder},
	{"the three spaces lean one way", "the product is three spaces, Machine, Agent and OS, each a zone of the core: Agent may lean on Machine and OS on both, never the reverse, and what they stand on imports none of them", Tree.spaces},
	{"the engine names no brick of a space", "the engine runs under the three spaces and composes whole with none: its zone imports the kernel and the APIs alone, so a space can be read, changed or deleted without the engine knowing", Tree.under},
	{"only one file names the bricks of the spaces", "a space is reached from outside the spaces by `core/core.go` alone, which hands its bricks to the engine: a program composes the core and never reaches into a space", Tree.handed},
	{"an API is a surface and holds no holder", "what an extension or a plugin is written against is a value and its types: what refuses, scopes or binds one is the engine's, so the surface cannot grow a second owner", Tree.surfaces},
	{"one door per real system", "a program is run and a file is written behind `core/engine/system`, the network is opened by `core/engine/link` and the face that listens, the database by `core/engine/memory`: the adapters still outside are a short list that only shrinks", Tree.doors},
	{"an extension keeps nothing only the owner can redo", "a secret, a pairing and a chain of steps are the engine's: what an extension keeps is a history the engine can empty and fill again, so deleting an extension loses nothing of the owner", Tree.kept},
	{"the proof of lockdown is the hypervisor's", "a guest that is not locked down never runs on the network: the proof is given by the brick that starts a machine, and the document of an image never claims it", Tree.lockdown},
	{"an extension declares its space", "a reader knows which of the three spaces a feature belongs to from its declaration, and the map shows it", Tree.spaced},
	{"a primitive needs no brick", "a primitive stands alone: it can be used, and judged, with nothing else of the product", Tree.standalone},
	{"no cycle of needs", "every brick can be built, proved and read before the bricks that need it", Tree.acyclic},
	{"one noun, one owner", "a call is answered by exactly one unit, under the noun the command line says: no two units have one name, and two bricks give calls under one noun only when one needs the other", Tree.nouns},
	{"a brick reaches another through its contract, and only if it needs it", "a brick can change everything behind its contract without breaking a neighbour, and its declaration tells the truth about what it depends on", Tree.throughContracts},
	{"layers import leftward only", "contract <- domain <- application <- infrastructure <- composition: a rule never depends on a technology", Tree.layers},
	{"a contract and a domain do no I/O", "what is true with nothing running stays true: no file, no network, no clock, no process", Tree.purity},
	{"a contract, a domain and an application speak the vocabulary of the kernel", "the machinery that derives programs is for adapters, proofs and programs alone", Tree.vocabulary},
	{"only the composition root names an adapter", "a technology is swapped in one file", Tree.adapters},
	{"product code never imports test code", "what ships links nothing written for a proof: a path that holds a `specs` folder is imported by a `_test.go` file or from under a `specs` folder, and by nothing else; the mark is a place, so the folder of a unit named so is the unit and no mark", Tree.unproved},
	{"test-only code lives in the marked places", "nothing that exists only for tests sits unmarked in the middle of product code: a fake, a stand-in and a suite are under the `specs` folder of their owner, or under the one of the root when several units share them", Tree.marked},
	{"a case of a fake system is attested or pending", "a fake claims only what a real system answered: a case whose bytes are not hashed by a row a real run wrote on each system that has its program, in that system's own file, is a line of `specs/systems/pending.txt`, and a line a real run attested, a line with no case and a line written twice fail, so the list only shrinks", Tree.attested},
	{"a proof reaches no real machine and no network", "a test runs on the fakes it is handed: `os/exec`, `net` and `net/http` are imported by the proofs that run the built program alone, each a line of one list that only shrinks", Tree.fenced},
	{"an extension imports the API, the standard library and itself", "an extension can be read, proved and deleted alone: it knows no brick of the core and no other extension", Tree.extensionImports},
	{"an extension exports one value", "everything an extension adds to a program is the value its `extension.go` answers, so one file says what it is", Tree.extensionValue},
	{"an extension reaches the world through its grants", "the handle is the only way to a machine, and a file of the host is touched by an adapter of an extension that declared it", Tree.extensionWorld},
	{"only the list of a program names an extension", "an extension is added or deleted with an empty diff in the core, the primitives, ui and the faces", Tree.unnamed},
	{"only the adapter of the configuration reads the environment", "how the program runs is read once, in one place, and each unit is handed its own section: no unit reads a variable of its own", Tree.environment},
	{"a configuration key is no setting and no key of a Machinefile", "how the PROGRAM runs is kept apart, by name, from a state of the owner's machine and from what a machine should be", Tree.configured},
	{"a page is blocks or code", "a page says who draws its body, and no unit says a tab: blocks by default, folded by a presenter in Go that is handed an answer and nothing else, or the code of one named file of `display/`; a body no page names, a presenter beside no page of blocks and TypeScript anywhere else in an extension are refused, so an extension that codes no page holds no TypeScript", Tree.paged},
	{"the API has one number in both languages", "what an extension imports in Go and in TypeScript is one API: the entry of `@spwn/extension` says the number `core/extension` is committed under, and its surface is read from that one file", Tree.twinned},
	{"the blocks of a page are one list", "the desktop app draws what the kernel writes and nothing else: each kind of block is written by `core/kernel/page`, read by `@spwn/extension` under the same word, and declared by no face, which declares no document, no read of a page and no tree of its own either", Tree.blocked},
	{"the tree is one shape in both languages", "a face draws the tree the engine answered: each shape of the tree is written by `core/kernel/page` and read by `@spwn/extension` under the same keys, each optional on both sides or on neither and of one type, so a key one side changes is changed on the other in the same change", Tree.treed},
	{"a block and a page are one shape in both languages", "a face draws the blocks and lists the pages the engine wrote: each block `core/kernel/page` writes, and a page as `machines.show` and `extensions.list` list it, is read by `@spwn/extension` under the same keys, each optional on both sides or on neither, so a key one side changes is changed on the other in the same change; a block or a page one side writes and the other does not read differs too", Tree.twinShapes},
	{"a page says an icon of the list and a place of its own", "a face draws every extension apart and names none: the icons are one closed list, drawn by `core/kernel/page` and read by `@spwn/extension` word for word, and every page an extension gives or will give says one of them and its place in the tree, a number from 1 no other page of its space says", Tree.iconed},
	{"a display never fetches", "a display draws the document it is given, so every face shows the same thing: it imports its own files, the generated types of its contract, the API and ui", Tree.displays},
	{"a face holds no rule", "the program has three faces, and each is thin: the desktop app holds a display, ui and the asking, and no `domain/`, since every rule is the core's; its application knows neither its shell nor what draws, which `infrastructure/` and the composition import", Tree.faces},
	{"TypeScript keeps the same layers", "a brick reads the same in both languages: the same folder names, the same direction", Tree.scriptLayers},
	{"a generated type has no twin written by hand", "a shape Go declares has one owner: TypeScript is handed it generated, and a declaration of the same name written by hand is a second owner that drifts", Tree.twins},
	{"the store is entries, each declared", "everything installable by name is a folder and a manifest, of a kind the source lists", Tree.stored},
	{"the document of a plugin is a manifest of the plugin API", "what a plugin may hold and declare is a closed list of contribution points, the keys `plugin.Document` describes: a key it does not describe is refused with its line, its column and the nearest key, a manifest says its kind and no number, and a setting says it has an effect exactly when the folder holds one", Tree.manifests},
	{"every property of a document is proved or pending", "what is supported is exactly the properties a description lists, and each owes its proofs: a proof with no case and no pending line blocks", Tree.supported},
	{"a proof names what its document owes", "a key that leaves a description takes its cases and its pending lines with it, in the same change", Tree.owedAlone},
	{"the pending list only shrinks", "a proof that waits is a line someone removes: a line a case already proves, or a line written twice, fails", Tree.shrinking},
	{"a case proves what it claims", "a case is a small document, the exact refusals it is read with, and the proofs it claims: a sentence that changed, or a claim its document does not exercise, fails; and an `effect` it claims is proved by the one run on fake systems, which bites: red without the property, red again with its word swapped", Tree.truthful},
	{"every described document is held to its proofs", "a document described on the schema is listed in `Documents`, so its properties are on the page of what is supported and each is proved or pending: a description the gate does not hold is a set of properties nothing proves", Tree.heldDocuments},
	{"what is retired is kept apart", "a key a document no longer has is the words of a refusal, said out of kindness: every one is in the `retired.go` beside its description, which imports the schema alone, and no live description names an old shape", Tree.retiredApart},
	{"the code of a plugin imports the plugin API alone", "a plugin of the store is read, proved and deleted alone: its code is one effect beside its manifest, listed by one line of the store, that knows the plugin API and the standard library, and no extension, no API of extensions, no kernel and no brick; its proof may use the kits of the plugin API, under its `specs/`", Tree.packages},
	{"an extension is a feature, never a thing a machine can have", "the list of extensions stays the short list of what spwn can do: an app, a setting or a skill is held by a plugin of the store", Tree.features},
	{"the store nests one way", "the four sizes of the store are read alone and compose upward: an image, a plugin, a kit of plugins, a template of an image and kits; nothing names what is above it, or beside it but a plugin it requires", Tree.nested},
	{"the tree says plugin", "one word for the one installable thing, in every zone, in the manual and at the root: the word it replaced stays only where a tool or the anatomy fixes it, each on a short list", Tree.worded},
	{"the skeleton imports nothing it replaces", "the new tree builds and is read with the old one deleted", Tree.apart},
	{"the skeleton never points back", "the new tree is read as if nothing came before it: nothing outside the folder of what it replaces names that folder, the one line that sets it aside for the toolchain and the bridges of one table excepted; and no page, declaration or folder says a word the product gave up", Tree.silent},
	{"the engine of this tree names nothing the released engine owns", "the new engine lives beside the released one and shares nothing it owns, so a bug of the new one cannot reach the old: outside an adapter `replaced` and the bridges of one table, no file names a `station` folder, a `STATION_` variable, the bundle `com.jterrazz.station`, a label under `com.jterrazz.spwn.` but `next`, `TART_HOME`, a `.tart` folder, or the keychain service `\"station\"`", Tree.unshared},
	{"what is replaced is reached through the bridges of one table", "the code that is replaced is not moved into the new tree: a face reaches it through a folder listed once, `Bridges`, so the swap is deleting each folder with its line, and it is done when the table is empty", Tree.bridged},
	{"a bridge is an adapter the composition alone names", "a bridge fills a gateway of the application and shows no type of the wire, so the application and what the owner touches never learn what is behind it, and deleting it changes one line of the composition", Tree.composedAlone},
	{"a command is its call, name for name, and a call is commanded", "the command line and the calls are one list read two ways: `spwn <noun> <verb>` is the call `<noun>.<verb>` a brick declares, another only by an exception of one table that says why, and none only when it says why; a call is the name of a command, is asked beside the command of its own noun, or says who asks it; a command that asks a call of another noun says why, and that never makes the call commanded; what a program runs hides under `internal` and is no call", Tree.commanded},
	{"a word of the command line has one owner", "nothing an extension or a brick is named can take a word the program says already: a noun of the core, a word that stands alone, the hidden noun, a word the command line gave up; an extension gives calls under its own name alone", Tree.shadowed},
	{"an extension says how each of its calls is commanded", "the machinery of a command of an extension is its manifest's, one entry per call it gives or owes with what the call acts on, a thing the program lists, and the same marks a brick has, held to one another the same way, so no law and no generator knows a feature", Tree.machinery},
	{"every call says what it takes", "the options of a command and the fields of the desktop app are derived from one declaration: each call a brick declares has its inputs written, an extension says them in the entry of its command and a command that is no call says its own; an input is an argument, an option or a switch, holds a name of a noun the program lists, a value of a closed kind or one word among a few, and is never an option a mark offers", Tree.shaped},
	{"every call says what it refuses with", "a typed action shows the failures of its own call, and an absent list is not an empty one: each call a brick declares has an entry under `refuses`, an extension writes `refuses` in the entry of each command, and the entry of a call that refuses with nothing of its own is empty; each failure the call's declaration in Go names is on it", Tree.refusing},
	{"a call that asks declares its question", "the words a person reads before saying yes or typing a name have one owner, the declaration of the call: its title, what the call does and what is lost; a document of a page says only that its button asks, a face reads the question from the declarations, and a call that asks nothing says none", Tree.questioned},
	{"an option is offered by a mark of its call", "no command declares `--plan`, `--yes`, `--confirm`, `--all-machines` or `--watch`: the call says it changes something, asks, fans out or watches, and the marks are held to one another", Tree.optioned},
	{"a call is local unless marked", "a paired Mac reaches the calls a declaration marks as far and no other: the keys, the secrets, the consents and the memory of this Mac are never marked, a device never clears what is said of itself, and what an extension says acts on this Mac stays on it", Tree.reach},
	{"every command, option, refusal and sentence has a story", "what a person types and what a person reads is told by a document of the test framework that crosses the built program and asserts something, or waits on a list that only shrinks: each command, told by a run that asserts what it prints, each option and refusal its marks and its inputs give it, each message and exit status, and each failure and finding, told by the sentence a person reads and never by a code, which no run prints without `--json`", Tree.storied},
	{"a failure and a finding are written where they are declared", "every sentence of the engine is read from its declaration, so a story is held to its words: a failure is one literal with its code, its type, its sentence and its repair under their names, each a text, and no function builds one; the sentence of a finding is written where the finding is", Tree.readable},
	{"a row is given a tone, never a colour", "what a person sees is said the same to a pipe: the tones are one closed list of the command line, each with what it means, a presenter names one, and the one adapter that knows who reads writes the escape of the terminal", Tree.toned},
	{"a presenter imports no call", "the command line is drawn apart from what it asks: a presenter is handed the documents of a contract, or the blocks of a page every face draws, and nothing else of a brick, and the generic UI knows no noun", Tree.presented},
	{"the generic UI names no noun", "what draws a heading, fields, a table, lines and a refusal is the same for every call: no identifier or literal of it names a noun of the command line, in either number, so a feature never reaches it", Tree.nounless},
	{"a presenter decides nothing", "the three outputs of one document say the same thing: a presenter draws what it is handed in its order, and a sort, a count, a comparison or a time is the engine's to answer", Tree.undecided},
	{"every call of the core is drawn, or waits", "each call a brick of the core declares has its presenter, or one line of a list that only shrinks, never both, and the list names only calls that exist; a page and every call of an extension are drawn by the one generic presenter", Tree.drawn},
	{"who reads a stream is read from a closed list", "the terminal adapter reads the few variables other tools and Spwn set to say who reads, each by its name, and never the whole environment", Tree.readers},
	{"a command crosses its face one way", "parsed, asked through a port, handed to a presenter, drawn by an adapter: what parses knows nothing of what draws, an adapter knows no presenter, and what reaches out is never started by what comes in", Tree.flow},
	{"what draws does no input and no output", "the generic UI and the presenters answer values an adapter writes, so one document is said the same to a person, to a pipe and as data", Tree.mute},
	{"`--json` is the data, never the drawing", "the one output that is a contract is the document a call answered, written as it is: its adapter imports nothing that draws, and a drawing is never serialised", Tree.data},
	{"`--json` answers one envelope", "the wire of `--json` is reserved before any presenter is written: an answer is `data`, the document the call answered, then `citation`, where a person reads the same thing, null until one is printed; the command line declares the two keys and the one adapter that writes `--json` says both, so a citation breaks no reader the day it comes", Tree.enveloped},
	{"no code of the command line forms a sentence", "a sentence a person reads has one owner: the unit whose call declares the failure or the finding, or the one list of messages of the command line, where an entry holds the sentence word for word or says it is owed", Tree.sentences},
	{"the program keeps its files under one leaf", "this tree runs beside the release it replaces and shares no path with it: the product names one folder name, which is not the name of the program, one brick writes it, and no code names another folder of the roots the system gives", Tree.beside},
	{"a kept record has one owner", "what only the owner can redo is kept in the memory of the engine under a name one brick declares, so the day the old memory is read each of its documents has one place to go: a brick of the engine or of a space keeps a record, a primitive keeps none, and an extension keeps a history", Tree.recorded},
	{"the migration map gives every path one owner", "what is replaced has exactly one destination, and the map cannot rot", Tree.owners},
	{"everything that is replaced has a row", "nothing of the product is left without a home: every unit of the code set aside goes to a unit of the skeleton, or is deleted with its reason", Tree.placed},
}

var (
	statuses  = []string{"outline", "living"}
	languages = []string{"go", "typescript", "swift", "rust", "shell", "markdown"}
	// value: the faces of the one program; the window, the Guide and the menu bar are parts of the desktop.
	programFaces = []string{"cli", "engine", "desktop"}
	// value: the one way a unit says its home was a choice the owner has not confirmed.
	chair = "chair, to confirm"
	rings = []string{"vocabulary", "machinery"}
	// value: the names a brick's folder may hold, and nothing else.
	facets = []string{"README.md", "brick.yaml", "contract", "internal", "composition.go", "specs", "skill", "page", "display", "package"}
	// value: the names the folder of an extension may hold: the same anatomy, declared by its one value.
	extensionFacets = []string{"README.md", "extension.yaml", "extension.go", "contract", "internal", "specs", "skill", "page", "display", "store"}
	// value: the names the folder of the program may hold, beside its faces.
	programFacets = []string{"README.md", programFile, programsList, "program.go", "specs"}
	// value: the layers of a brick, each importing only the ones before it; the last is its proofs, and everything
	// that exists for them alone.
	layers = []string{"contract", "internal/domain", "internal/application", "internal/infrastructure", ".", marker}
	// value: the names a folder of test-only code is known by, each a whole segment of a path: a fake, a stand-in.
	testOnly = []string{"fake", "standin"}
	// value: the clause that names the Go code of a folder, its tests excepted: a suite is a name that ends in `test`.
	clause = regexp.MustCompile(`(?m)^package (\w+)$`)
	// value: the libraries the module may require, and the places that import each. The validator of JSON Schema,
	// and what it is built on, are held by these rules alone: they judge the generated schemas with it. The calls of
	// the system on a descriptor are the engine's alone, which holds its folder by one.
	// invariant: the folder of these rules may import each of them too.
	libraries = map[string][]string{
		"go.yaml.in/yaml/v3": {
			"core/kernel/schema", "primitives/library", "core/engine/host", configurationAdapter,
			"core/machine/setting/internal/infrastructure/files", "core/machine/machinefile/internal/infrastructure/files",
			"app/cli/infrastructure/outbound/terminal", "app/specs",
		},
		"github.com/santhosh-tekuri/jsonschema/v6": {},
		"golang.org/x/text":                        {},
		"golang.org/x/sys":                         {},
		"golang.org/x/sys/unix":                    {"app/engine/engine.go"},
	}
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
	api         = "core/extension"
	conformance = "core/engine/specs/extensiontest"
	// value: the zone under the three spaces, and its bricks that are the one door to a real system each.
	engineZone = "core/engine"
	systemDoor = "core/engine/system"
	linkDoor   = "core/engine/link"
	memoryDoor = "core/engine/memory"
	// value: the one file outside the spaces that names their bricks.
	coreFile = "core/core.go"
	// value: the one folder name that marks test-only code in Go, in a unit and at the root.
	marker    = "specs"
	scriptAPI = "@spwn/extension"
	hostFiles = "host-files"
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
	// value: the one file outside the folder of what is replaced that names it: the toolchain is told to leave it.
	toolchain = "studio.config.ts"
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

func formOf(status string, living form) form {
	if status == "outline" {
		return outlined
	}
	return living
}

// value: what is wrong with a declaration every unit makes: its status, and who placed it.
func (t Tree) declared(file, status, decidedBy string) []string {
	var v []string
	if !slices.Contains(statuses, status) {
		v = append(v, fmt.Sprintf("%s: status %q is not one of %v", file, status, statuses))
	}
	if decidedBy != "" && decidedBy != chair {
		v = append(v, fmt.Sprintf("%s: decided-by %q: a home the owner has not confirmed is said `%s`", file, decidedBy, chair))
	}
	return v
}

func (t Tree) described() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		if zone.Program {
			continue
		}
		if zone.Path != zonePath {
			v = append(v, fmt.Sprintf("%s/zone.yaml: declares the zone %q", zonePath, zone.Path))
		}
		status := "living"
		if zone.Status != "" {
			status = zone.Status
		}
		v = append(v, t.declared(zonePath+"/zone.yaml", status, zone.DecidedBy)...)
		v = append(v, t.readme(zonePath, zonePath, zone.Purpose, formOf(status, bordered))...)
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if t.Zones[brick.Zone].Program {
			file := brickPath + "/" + programFile
			if brick.Name != t.Product.Program {
				v = append(v, fmt.Sprintf("%s: declares the program %q, and the product names its program %q", file, brick.Name, t.Product.Program))
			}
			v = append(v, t.declared(file, brick.Status, "")...)
			if !slices.Contains(languages, brick.Language) {
				v = append(v, fmt.Sprintf("%s: language %q is not one of %v", file, brick.Language, languages))
			}
			v = append(v, t.readme(brickPath, brickPath, brick.Purpose, bordered)...)
			continue
		}
		if brick.Extension != nil {
			if brick.Name != path.Base(brickPath) {
				v = append(v, fmt.Sprintf("%s/extension.yaml: declares the extension %q: run `make skeleton-generate`", brickPath, brick.Name))
			}
			v = append(v, t.declared(brickPath+"/extension.yaml", brick.Status, "")...)
			v = append(v, t.readme(brickPath, path.Base(brickPath), brick.Purpose, formOf(brick.Status, bordered))...)
			continue
		}
		if brick.Name != path.Base(brickPath) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: declares the brick %q", brickPath, brick.Name))
		}
		v = append(v, t.declared(brickPath+"/brick.yaml", brick.Status, brick.DecidedBy)...)
		if !slices.Contains(languages, brick.Language) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: language %q is not one of %v", brickPath, brick.Language, languages))
		}
		if (brick.Zone == kernel) != slices.Contains(rings, brick.Ring) {
			v = append(v, fmt.Sprintf("%s/brick.yaml: a brick of the kernel, and only one, declares its ring, one of %v", brickPath, rings))
		}
		living := bordered
		if brick.Zone == kernel {
			living = bare
		}
		v = append(v, t.readme(brickPath, brick.Name, brick.Purpose, formOf(brick.Status, living))...)
	}
	for _, facePath := range t.hostPaths() {
		face := t.Faces[facePath]
		if face.Name != path.Base(facePath) {
			v = append(v, fmt.Sprintf("%s/face.yaml: declares the face %q", facePath, face.Name))
		}
		v = append(v, t.declared(facePath+"/face.yaml", face.Status, face.DecidedBy)...)
		if !slices.Contains(languages, face.Language) {
			v = append(v, fmt.Sprintf("%s/face.yaml: language %q is not one of %v", facePath, face.Language, languages))
		}
		v = append(v, t.readme(facePath, face.Name, face.Purpose, formOf(face.Status, bordered))...)
	}
	for _, unitPath := range t.unitPaths() {
		unit := t.Units[unitPath]
		if unit.Inline {
			v = append(v, t.declared("product.yaml: the unit "+unitPath, unit.Status, unit.DecidedBy)...)
			if _, err := fs.Stat(t.FS, unitPath); err != nil && unit.Status == "living" {
				v = append(v, fmt.Sprintf("product.yaml: the unit %s is declared living, and is no folder", unitPath))
			}
			continue
		}
		if unit.Name != path.Base(unitPath) {
			v = append(v, fmt.Sprintf("%s/unit.yaml: declares the unit %q", unitPath, unit.Name))
		}
		v = append(v, t.declared(unitPath+"/unit.yaml", unit.Status, unit.DecidedBy)...)
		v = append(v, t.readme(unitPath, unit.Name, unit.Purpose, formOf(unit.Status, bare))...)
	}
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			_, isBrick := t.Bricks[kind.Owner]
			if !isBrick {
				v = append(v, fmt.Sprintf("%s/zone.yaml: the kind %s is read by %q, which is no brick", zonePath, kind.Name, kind.Owner))
			}
			v = append(v, t.declared(zonePath+"/zone.yaml: the kind "+kind.Name, kind.Status, kind.DecidedBy)...)
			v = append(v, t.readme(zonePath+"/"+kind.Name, kind.Name, kind.Purpose, bare)...)
		}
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

// invariant: a README opens with its title and its purpose. A zone and a living unit then say what they own and
// what they never do; an outline says its contract in three lines: what it owns, what it imports, what imports it.
func (t Tree) readme(dir, title, purpose string, owes form) []string {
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
	case owes == bordered && (!strings.Contains(rest, "\n## Owns\n\n- ") || !strings.Contains(rest, "\n## Never\n\n- ")):
		v = append(v, dir+"/README.md: does not say what it owns and what it never does, under `## Owns` and `## Never`")
	case owes == outlined && !contract.MatchString(rest):
		v = append(v, dir+"/README.md: an outline says its contract in three lines, under `## Contract`: `- Owns:`, `- Imports:`, `- Imported by:`")
	}
	return v
}

var contract = regexp.MustCompile(`^\n## Contract\n\n- Owns: [^\n]+\n- Imports: [^\n]+\n- Imported by: [^\n]+\n`)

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
		if zone.Program {
			continue
		}
		for _, entry := range t.entries(zonePath) {
			name := entry.Name()
			_, isBrick := t.Bricks[zonePath+"/"+name]
			ofTheAPI := zone.API && !entry.IsDir() && (isGo(name) || name == "api.txt" || strings.HasSuffix(name, ".schema.json"))
			ofTheSource := zone.Effects != nil && name == storesList
			if !isBrick && !ofTheAPI && !ofTheSource && name != "README.md" && name != "zone.yaml" && !slices.Contains(zone.Holds, name) && !zone.kind(name) {
				v = append(v, fmt.Sprintf("%s/%s: neither a brick nor a name its zone declares", zonePath, name))
			}
		}
	}
	for _, parent := range t.parents() {
		for _, entry := range t.entries(parent) {
			composed := parent == path.Dir(coreFile) && (parent+"/"+entry.Name() == coreFile || entry.Name() == marker)
			if _, isZone := t.Zones[parent+"/"+entry.Name()]; !isZone && entry.Name() != "README.md" && !composed {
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
			case t.Zones[brick.Zone].Program:
				known = slices.Contains(programFacets, name) || slices.Contains(brick.Faces, name)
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
	outline := func(dir string, declaration ...string) {
		for _, name := range t.files(dir, func(string) bool { return true }) {
			if name != dir+"/README.md" && !slices.Contains(declaration, strings.TrimPrefix(name, dir+"/")) {
				v = append(v, name+": inside an outline, which holds its README and its declaration alone")
			}
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		switch held := t.files(brickPath, func(string) bool { return true }); {
		case brick.Status == "outline" && brick.Extension != nil:
			outline(brickPath, "extension.yaml", "extension.go")
		case brick.Status == "outline":
			outline(brickPath, "brick.yaml")
		case brick.Status == "living" && !slices.ContainsFunc(held, isCode):
			v = append(v, brickPath+": declared living, and holds no code")
		}
	}
	for _, zonePath := range t.zonePaths() {
		if t.Zones[zonePath].Status == "outline" {
			outline(zonePath, "zone.yaml")
		}
	}
	for _, facePath := range t.hostPaths() {
		switch held := t.files(facePath, isCode); {
		case t.Faces[facePath].Status == "outline":
			outline(facePath, "face.yaml")
		case t.Faces[facePath].Status == "living" && len(held) == 0:
			v = append(v, facePath+": declared living, and holds no code")
		}
	}
	for _, unitPath := range t.unitPaths() {
		if unit := t.Units[unitPath]; unit.Status == "outline" && !unit.Inline {
			outline(unitPath, "unit.yaml")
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
			suite := t.proof(file) && strings.HasPrefix(inside+"/", conformance+"/")
			if !isLocal || to == "" || to == from || slices.Contains(t.Zones[from].Imports, to) || t.specimenInAProof(file, inside) || suite {
				continue
			}
			v = append(v, fmt.Sprintf("%s: imports %s, and %s does not import %s: zones import downward only", file, inside, from, to))
		}
	}
	return v
}

// value: the three spaces of the product, the one that leans on nothing first: a space leans on the ones before it.
var threeSpaces = []string{"machine", "agent", "os"}

// invariant: the three spaces are zones of the core, one each, each in the folder of its name, and they lean one
// way: a space imports the spaces before it alone. What a space stands on, the kernel, an API or any zone a space
// imports that is none, imports no space.
func (t Tree) spaces() []string {
	var v []string
	held := map[string]string{}
	under := map[string]bool{kernel: true}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		under[zonePath] = under[zonePath] || zone.API
		if zone.Space == "" {
			continue
		}
		switch other, taken := held[zone.Space]; {
		case !slices.Contains(threeSpaces, zone.Space):
			v = append(v, fmt.Sprintf("%s/zone.yaml: space %q is not one of %v", zonePath, zone.Space, threeSpaces))
		case taken:
			v = append(v, fmt.Sprintf("%s/zone.yaml: the space %s is already %s", zonePath, zone.Space, other))
		case zonePath != "core/"+zone.Space:
			v = append(v, fmt.Sprintf("%s/zone.yaml: the space %s lives in core/%s", zonePath, zone.Space, zone.Space))
		}
		held[zone.Space] = zonePath
		for _, imported := range zone.Imports {
			below := t.Zones[imported].Space
			if below == "" {
				under[imported] = true
			} else if slices.Index(threeSpaces, below) >= slices.Index(threeSpaces, zone.Space) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s: the spaces lean one way, %s, and the space %s never leans on the space %s", zonePath, imported, strings.Join(threeSpaces, " <- "), zone.Space, below))
			}
		}
	}
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, imported := range zone.Imports {
			if under[zonePath] && zone.Space == "" && t.Zones[imported].Space != "" {
				v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, a space: what a space stands on, the kernel, an API or a zone a space imports, imports no space", zonePath, imported))
			}
		}
	}
	for _, space := range threeSpaces {
		if held[space] == "" {
			v = append(v, fmt.Sprintf("product.yaml: the space %s is no zone: the core is the kernel, the two APIs and the three spaces, core/%s among them", space, space))
		}
	}
	return v
}

// invariant: an extension says which of the three spaces it adds a capability to.
func (t Tree) spaced() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		if space := t.Bricks[brickPath].Extension.Space; !slices.Contains(threeSpaces, space) {
			v = append(v, fmt.Sprintf("%s/extension.yaml: space %q: an extension says which space it adds a capability to, one of %v", brickPath, space, threeSpaces))
		}
	}
	return v
}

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

// value: whether an import is the specimen extension, named by a proof: the one extension anything but a program's
// list may name, so that no proof of the core names an extension a program ships.
func (t Tree) specimenInAProof(file, inside string) bool {
	zone := t.Zones[t.zoneOf(inside)]
	return zone.Specimen != "" && t.proof(file) && strings.HasPrefix(inside+"/", zone.Path+"/"+zone.Specimen+"/")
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
	}
	needs := func(brickPath, other string) bool { return slices.Contains(t.Bricks[brickPath].Needs, other) }
	givers := map[string][]string{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		for _, published := range slices.Concat(brick.Publishes.Calls, brick.Publishes.Owed) {
			noun, _, _ := strings.Cut(published, ".")
			holder, isName := named[noun]
			switch {
			case isName && holder != brickPath && t.Bricks[holder].Zone != kernel && !needs(brickPath, holder):
				v = append(v, fmt.Sprintf("%s/brick.yaml: gives %s under `%s`, the name of %s, which it does not need", brickPath, published, noun, holder))
			default:
				for _, other := range givers[noun] {
					if other != brickPath && !needs(brickPath, other) && !needs(other, brickPath) {
						v = append(v, fmt.Sprintf("%s/brick.yaml: gives %s under the noun `%s`, which %s gives too: two bricks share a noun only when one needs the other", brickPath, published, noun, other))
					}
				}
			}
			if !slices.Contains(givers[noun], brickPath) {
				givers[noun] = append(givers[noun], brickPath)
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
			lists := t.Zones[t.Bricks[home].Zone].Program || t.Bricks[home].Composes
			switch target := t.Bricks[owner]; {
			case !slices.Contains(t.Bricks[home].Needs, owner):
				v = append(v, fmt.Sprintf("%s: imports %s, which %s/%s does not need", file, owner, home, t.Bricks[home].Declaration()))
			case target.Zone != kernel && door == "" && !lists:
				v = append(v, fmt.Sprintf("%s: imports the composition root of %s, which a program or the brick that composes its zone alone lists: a brick reaches another through its contract", file, owner))
			case target.Zone != kernel && door != "" && door != "contract" && !underSpecs(door):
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

func (t Tree) layers() []string {
	var v []string
	outside := t.eachImport(func(file string, layer int, _, _, within string, own bool) {
		if own && layerOf(within) > layer && !(t.proof(file) && layerOf(within) == specsLayer) {
			v = append(v, fmt.Sprintf("%s: imports %s: a layer imports only the layers before it (%s)", file, within, "contract <- domain <- application <- infrastructure <- composition"))
		}
	})
	return append(outside, v...)
}

func (t Tree) purity() []string {
	var v []string
	t.eachImport(func(file string, layer int, _, imported, _ string, _ bool) {
		if layer <= domainLayer && slices.Contains(impure, imported) {
			v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter", file, imported))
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
		case layer == infrastructureLayer:
			v = append(v, fmt.Sprintf("%s: imports %s: an adapter never imports another", file, within))
		case layer != compositionLayer && !proof:
			v = append(v, fmt.Sprintf("%s: imports %s: only the composition root names an adapter", file, within))
		}
	})
	return v
}

// invariant: an import of a path that holds a marked folder is made by a proof: a `_test.go` file, or a file that
// is itself under a marked folder. These laws are under the one of the root.
func (t Tree) unproved() []string {
	var v []string
	for _, file := range t.goFiles() {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal && t.tests(inside) {
				v = append(v, fmt.Sprintf("%s: imports %s: product code never imports test code; what is under a `%s` folder is imported by a `_test.go` file or from under a `%s` folder", file, inside, marker, marker))
			}
		}
	}
	return v
}

// value: whether a folder is a suite: its Go code, its own tests excepted, is named with a name that ends in `test`,
// and every file that imports it is a proof. A folder nothing imports is none, and neither is one product code
// imports, whatever its name.
func (t Tree) suite(dir string, importers []string) bool {
	named := false
	for _, entry := range t.entries(dir) {
		if name := entry.Name(); !entry.IsDir() && isGo(name) && !strings.HasSuffix(name, "_test.go") {
			raw, _ := fs.ReadFile(t.FS, dir+"/"+name)
			said := clause.FindSubmatch(raw)
			named = named || said != nil && strings.HasSuffix(string(said[1]), "test")
		}
	}
	return named && len(importers) > 0 && !slices.ContainsFunc(importers, func(file string) bool { return !t.proof(file) })
}

// invariant: a folder is test-only, and is under a marked folder, when a segment of its path is exactly `fake` or
// `standin`, or when it is a suite. A name that only ends like one, in a path or on product code, is left alone.
func (t Tree) marked() []string {
	var v []string
	importers := map[string][]string{}
	for _, file := range t.goFiles() {
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal {
				importers[inside] = append(importers[inside], file)
			}
		}
	}
	seen := map[string]bool{}
	for _, file := range t.zoneFiles(func(string) bool { return true }) {
		for dir := path.Dir(file); dir != "."; dir = path.Dir(dir) {
			if seen[dir] {
				break
			}
			seen[dir] = true
			if (slices.Contains(testOnly, path.Base(dir)) || t.suite(dir, importers[dir])) && !t.tests(dir) {
				v = append(v, fmt.Sprintf("%s: a folder of test-only code outside a `%s` folder: a fake, a stand-in and a suite live under the `%s` of their owner, or of the root when several units share them", dir, marker, marker))
			}
		}
	}
	slices.Sort(v)
	return v
}

// value: the folder of the fake systems the root shares: the cases of its programs, the rows a real run wrote, and
// the cases that wait for one.
const (
	fakeSystems = marker + "/systems"
	fakeCases   = fakeSystems + "/programs/*/cases/*.spec.yaml"
	fakeRows    = fakeSystems + "/attested/*.yaml"
	fakePending = fakeSystems + "/pending.txt"
)

// invariant: a case is attested when, on each system that has the program its folder names, a row a real run wrote in
// the file of that system names its path and the hash of its bytes. A row attests its own system alone, and a case
// edited by hand is attested no more. No clock is read: what is stale is a hash.
func (t Tree) attested() []string {
	var v []string
	rows := map[string]bool{}
	written, _ := fs.Glob(t.FS, fakeRows)
	for _, file := range written {
		system := strings.TrimSuffix(path.Base(file), ".yaml")
		raw, _ := fs.ReadFile(t.FS, file)
		var said []struct {
			Case string `yaml:"case"`
			Hash string `yaml:"hash"`
		}
		if err := decodeLoose(raw, &said); err != nil {
			v = append(v, file+": unreadable: "+err.Error())
		}
		for _, row := range said {
			rows[system+" "+row.Case+" "+row.Hash] = true
		}
	}
	raw, _ := fs.ReadFile(t.FS, fakePending)
	waiting := map[string]int{}
	var lines []string
	for _, line := range strings.Split(strings.TrimSpace(string(raw)), "\n") {
		if line = strings.TrimSpace(line); line != "" {
			if waiting[line]++; waiting[line] == 1 {
				lines = append(lines, line)
			}
		}
	}
	cases, _ := fs.Glob(t.FS, fakeCases)
	for _, file := range cases {
		read, _ := fs.ReadFile(t.FS, file)
		sum := sha256.Sum256(read)
		name := strings.TrimPrefix(file, fakeSystems+"/")
		program := strings.Split(name, "/")[1]
		var missing []string
		for _, system := range systems.All() {
			if system.Has([]string{program}) && !rows[system.Name+" "+name+" sha256:"+hex.EncodeToString(sum[:])] {
				missing = append(missing, system.Name)
			}
		}
		switch attested := len(missing) == 0; {
		case attested && waiting[name] > 0:
			v = append(v, fmt.Sprintf("%s: %s: attested by a real run on each system that has %s, so its line leaves the list", fakePending, name, program))
		case !attested && waiting[name] == 0:
			v = append(v, fmt.Sprintf("%s: a case no real run attested on %s, and no line of %s lists it: a real run on each system that has %s attests it, or it waits on its line", file, strings.Join(missing, " nor on "), fakePending, program))
		}
	}
	for _, line := range lines {
		switch {
		case !slices.Contains(cases, fakeSystems+"/"+line):
			v = append(v, fmt.Sprintf("%s: %s: no case has that path, so its line leaves the list", fakePending, line))
		case waiting[line] > 1:
			v = append(v, fmt.Sprintf("%s: %s: written twice", fakePending, line))
		}
	}
	return v
}

// value: the proofs that run the built program, or the toolchain that builds it, and why each must; a line leaves
// when its proof no longer does.
var runsTheProgram = map[string]string{
	"app/specs/home_test.go":                      "it builds the program and runs it, as a person does, in a home made for the run",
	"app/specs/deletion_test.go":                  "it builds the program with each extension deleted",
	"app/specs/engine_test.go":                    "it asks the engine's socket, and stands one that answers beside it",
	"specs/architecture/skeleton/borders/main.go": "it runs the proof of each border, as the gate does",
}

// value: what reaches a real machine or the network from a proof.
var dialling = []string{"os/exec", "net", "net/http"}

func (t Tree) fenced() []string {
	var v []string
	for _, file := range t.goFiles() {
		if !t.proof(file) {
			continue
		}
		reached := slices.DeleteFunc(t.imports(file), func(imported string) bool { return !slices.Contains(dialling, imported) })
		_, listed := runsTheProgram[file]
		switch {
		case listed && len(reached) == 0:
			v = append(v, fmt.Sprintf("%s: listed as a proof that runs the built program, and imports none of %s: its line leaves the list", file, strings.Join(dialling, ", ")))
		case !listed:
			for _, imported := range reached {
				v = append(v, fmt.Sprintf("%s: imports %s: a proof reaches no real machine and no network; it runs on the fakes it is handed", file, imported))
			}
		}
	}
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
				case !isLocal && !strings.Contains(first, "."), inside == api, inside == conformance && t.proof(file), strings.HasPrefix(inside+"/", brickPath+"/"):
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
		if home.Extension == nil || t.proof(file) || !slices.Contains(reaching, imported) {
			return
		}
		switch {
		case layer <= applicationLayer:
			v = append(v, fmt.Sprintf("%s: imports %s: the contract, the domain and the application of an extension reach a machine through the handle, and the host through a gateway of its application", file, imported))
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
		reader := path.Join(t.program(), cliFace, readerAdapter)
		if strings.HasPrefix(file, configurationAdapter+"/") || strings.HasPrefix(file, reader+"/") || t.proof(file) || strings.Contains(file, ".test.") {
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
	for _, entryPath := range t.entryPaths() {
		for _, setting := range t.document(entryPath).Settings {
			owners[setting.Name] = "the setting " + setting.Name + " of " + entryPath
		}
	}
	for _, brickPath := range t.extensions() {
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
			if given != marker {
				names = append(names, name{brickPath, given, word(given)})
			}
		}
	}
	for _, file := range t.zoneFiles(func(string) bool { return true }) {
		program := t.Zones[t.zoneOf(file)].Program
		if t.zoneOf(file) == home || strings.Contains(file, ".generated.") || program && (file == t.zoneOf(file)+"/"+programsList || t.proof(file)) {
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

// value: every entry of a source: the store's, and the ones an extension ships for a kind it owns.
func (t Tree) entryPaths() []string {
	var entries []string
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			for _, entry := range t.entries(zonePath + "/" + kind.Name) {
				if entry.Name() != "README.md" {
					entries = append(entries, zonePath+"/"+kind.Name+"/"+entry.Name())
				}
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

func (t Tree) stored() []string {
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
		if err := decodeLoose(raw, &entry); err != nil || !slices.Contains([]string{entry.Kind, entry.Kind + "s"}, path.Base(path.Dir(entryPath))) || entry.Name != path.Base(entryPath) {
			v = append(v, fmt.Sprintf("%s: an entry is a folder with an entry.yaml that declares its own kind and name", entryPath))
		}
	}
	return v
}

// value: what the document of an entry of the store names: the sizes it is made of, and what it holds.
type document struct {
	Image    string   `yaml:"image"`
	Kits     []string `yaml:"kits"`
	Plugins  []string `yaml:"plugins"`
	Requires []string `yaml:"requires"`
	Provides []string `yaml:"provides"`
	Settings []struct {
		Name string `yaml:"name"`
	} `yaml:"settings"`
}

func (t Tree) document(entryPath string) document {
	var d document
	raw, _ := fs.ReadFile(t.FS, entryPath+"/entry.yaml")
	_ = decodeLoose(raw, &d)
	return d
}

// value: the sizes of the store, the smallest first, and what each may name: the source it reaches, by the key that
// names it. A template names an image and kits, a kit names plugins, a plugin names the plugins it requires.
var nesting = map[string]map[string]string{
	"images":    {},
	"plugins":   {"requires": "plugins"},
	"kits":      {"plugins": "plugins"},
	"templates": {"image": "images", "kits": "kits"},
}

// invariant: the store nests one way. An entry names only what its size may name, and every name it gives is an
// entry of the source below.
func (t Tree) nested() []string {
	var v []string
	for _, entryPath := range t.entryPaths() {
		source := path.Dir(entryPath)
		allowed, sized := nesting[path.Base(source)]
		if !sized || t.Bricks[t.brickOf(entryPath)].Extension != nil {
			continue
		}
		d := t.document(entryPath)
		named := map[string][]string{"kits": d.Kits, "plugins": d.Plugins, "requires": d.Requires}
		if d.Image != "" {
			named["image"] = []string{d.Image}
		}
		for _, key := range []string{"image", "kits", "plugins", "requires"} {
			below, may := allowed[key]
			for _, name := range named[key] {
				if !may {
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which an entry of %s never does: a template names an image and kits, a kit names plugins, a plugin names the plugins it requires", entryPath, name, key, path.Base(source)))
				} else if !slices.Contains(t.entryPaths(), path.Dir(source)+"/"+below+"/"+name) {
					v = append(v, fmt.Sprintf("%s: names %s under `%s`, which is no entry of %s/%s", entryPath, name, key, path.Dir(source), below))
				}
			}
		}
	}
	return v
}

// value: the word the plugin replaced, as a word: a path that holds it as a folder (`package/src`) is not it.
var retired = regexp.MustCompile(`(?i)(^|[^/\w-])packages?($|[^/\w-])`)

// value: the short list of what still says the word, each a name a tool or the anatomy fixes: the manifest of npm, and the one of Swift with its lock, by name;
// the clause that opens a Go file, in a file or in the text of one a proof writes; the key of the workspace of pnpm;
// the folder of the anatomy a zone says it holds.
var fixed = []*regexp.Regexp{
	regexp.MustCompile(`package\.json`),
	regexp.MustCompile(`Package\.(swift|resolved)`),
	regexp.MustCompile(`(?m)(^|")package [a-z_]+($|\\n)`),
	regexp.MustCompile(`(?m)^packages:$`),
	regexp.MustCompile(`(?m)^ +- package$`),
}

// invariant: the word is refused as the vocabulary of this tree, never as the syntax another tool requires. Each
// form is one whole line, in the one file its tool reads, by the name the tool fixes: the table of the manifest of
// Cargo, the table of each crate in its lock, the line that declares the manifest of Swift. Everything else in
// those files is read like any file.
var required = map[string]*regexp.Regexp{
	"Cargo.toml":    regexp.MustCompile(`(?m)^\[package\]$`),
	"Cargo.lock":    regexp.MustCompile(`(?m)^\[\[package\]\]$`),
	"Package.swift": regexp.MustCompile(`(?m)^let package = Package\($`),
}

// value: the files of the root a tool writes whole, which nobody words.
var locked = []string{"pnpm-lock.yaml", "go.sum"}

// invariant: the tree says plugin: the word it replaced is in no file of a zone, of the manual or of the root, but
// in the forms of the short list. What is replaced and the map of where it goes are not read, nor are these laws,
// which must say the word to refuse it.
func (t Tree) worded() []string {
	var v []string
	read := slices.Concat(t.zoneFiles(func(string) bool { return true }), t.files("docs", func(string) bool { return true }))
	for _, entry := range t.entries(".") {
		if !entry.IsDir() && !slices.Contains(locked, entry.Name()) {
			read = append(read, entry.Name())
		}
	}
	for _, file := range read {
		raw, _ := fs.ReadFile(t.FS, file)
		for _, form := range fixed {
			raw = form.ReplaceAll(raw, nil)
		}
		if form, ofATool := required[path.Base(file)]; ofATool {
			raw = form.ReplaceAll(raw, nil)
		}
		if retired.Match(raw) {
			v = append(v, file+": says `package`: a thing a machine can have is a plugin")
		}
	}
	return v
}

// value: the zones that are a source: the ones that list kinds.
func (t Tree) sources() []string {
	return slices.DeleteFunc(t.zonePaths(), func(zonePath string) bool { return len(t.Zones[zonePath].Kinds) == 0 })
}

// value: the plugins of the store, each by its folder: the entries of the source of plugins that no extension ships.
func (t Tree) pluginPaths() []string {
	return slices.DeleteFunc(t.entryPaths(), func(entryPath string) bool {
		return path.Base(path.Dir(entryPath)) != pluginsKind || t.Bricks[t.brickOf(entryPath)].Extension != nil
	})
}

// value: the manifest of a plugin, read as the API declares it: a key the API does not have is an error.
func (t Tree) manifest(pluginPath string) (plugin.Manifest, *schema.Node, error) {
	raw, err := fs.ReadFile(t.FS, pluginPath+"/entry.yaml")
	if err != nil {
		return plugin.Manifest{}, nil, errors.New("it has no entry.yaml")
	}
	m, root, refusals := plugin.Document.Parse(pluginPath+"/entry.yaml", raw)
	if len(refusals) > 0 {
		return m, root, refusals
	}
	return m, root, nil
}

// invariant: the document of a plugin is a manifest of the plugin API and nothing more: it is read whole by the one
// description of the API, every refusal said with its line and its column, it is named after its folder, and its
// settings say they have an effect exactly when the folder holds one.
func (t Tree) manifests() []string {
	var v []string
	for _, pluginPath := range t.pluginPaths() {
		m, _, err := t.manifest(pluginPath)
		if err != nil {
			v = append(v, strings.Split(err.Error(), "\n")...)
			continue
		}
		_, missing := fs.Stat(t.FS, pluginPath+"/"+effectFile)
		says := slices.ContainsFunc(m.Settings, func(setting plugin.Setting) bool { return setting.Effect })
		switch {
		case m.Name != path.Base(pluginPath):
			v = append(v, fmt.Sprintf("%s/entry.yaml: declares the plugin %q", pluginPath, m.Name))
		case says && missing != nil:
			v = append(v, fmt.Sprintf("%s/entry.yaml: a setting says `effect: true`, and the folder holds no `%s`", pluginPath, effectFile))
		case !says && missing == nil:
			v = append(v, fmt.Sprintf("%s/%s: an effect no setting of the manifest declares with `effect: true`", pluginPath, effectFile))
		}
	}
	return v
}

// invariant: the code of a source is its list and the effects it lists. An effect is one file beside the manifest of
// its plugin, imports the plugin API and the standard library, and is listed.
func (t Tree) packages() []string {
	var v []string
	for _, zonePath := range t.sources() {
		list := zonePath + "/" + storesList
		listed := t.imports(list)
		for _, file := range t.files(zonePath, isGo) {
			dir := path.Dir(file)
			isEntry := slices.Contains(t.entryPaths(), dir)
			isEffect := isEntry && (path.Base(file) == effectFile || t.proof(file))
			if isEffect && t.Zones[zonePath].Effects == nil {
				v = append(v, fmt.Sprintf("%s: an effect, in a source whose `zone.yaml` declares no effects", file))
			}
			if file != list && !isEffect {
				v = append(v, fmt.Sprintf("%s: code of the store is the list, `%s`, and an `%s` beside the document of a plugin", file, list, effectFile))
				continue
			}
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				first, _, _ := strings.Cut(imported, "/")
				switch {
				case !isLocal && !strings.Contains(first, "."), inside == pluginAPI, inside == dir && t.proof(file), strings.HasPrefix(inside, pluginAPI+"/specs/") && t.proof(file):
				case file == list && slices.Contains(t.entryPaths(), inside):
				default:
					v = append(v, fmt.Sprintf("%s: imports %s: the code of a plugin imports the plugin API (%s) and the standard library, never the kernel, the API of extensions, an extension or a brick", file, imported, pluginAPI))
				}
			}
			if isEffect && !t.proof(file) && !slices.Contains(listed, Module+"/"+dir) {
				v = append(v, fmt.Sprintf("%s: an effect no line of %s lists", file, list))
			}
		}
	}
	return v
}

// invariant: no extension has the name of a plugin of the store, or of a command a plugin provides.
func (t Tree) features() []string {
	var v []string
	had := map[string]string{}
	for _, entryPath := range t.entryPaths() {
		if t.Bricks[t.brickOf(entryPath)].Extension != nil {
			continue
		}
		var entry struct {
			Provides []string `yaml:"provides"`
		}
		raw, _ := fs.ReadFile(t.FS, entryPath+"/entry.yaml")
		_ = decodeLoose(raw, &entry)
		for _, name := range append(entry.Provides, path.Base(entryPath)) {
			had[name] = entryPath
		}
	}
	for _, brickPath := range t.extensions() {
		if entryPath, isPackage := had[path.Base(brickPath)]; isPackage {
			v = append(v, fmt.Sprintf("%s: has the name of what the plugin %s gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store", brickPath, entryPath))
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
				v = append(v, fmt.Sprintf("%s: says %s: a display never fetches; it draws the document it is given, and a face does the asking", file, said))
			}
			for _, spec := range t.scriptImports(file) {
				if !strings.HasPrefix(spec, display+"/") && t.zoneOf(spec) != "ui" && spec != scriptAPI && !proves(file, spec) {
					v = append(v, fmt.Sprintf("%s: imports %s: a display imports its own files, the generated types of its contract, the API (%s) and ui", file, spec, scriptAPI))
				}
			}
		}
	}
	return v
}

// invariant: the engine stands under the spaces: its zone imports the kernel and the APIs, and nothing else.
func (t Tree) under() []string {
	var v []string
	zone, opened := t.Zones[engineZone]
	if !opened {
		return []string{"product.yaml: " + engineZone + " is no zone: the core is the kernel, the two APIs, the engine and the three spaces"}
	}
	for _, imported := range zone.Imports {
		switch below := t.Zones[imported]; {
		case below.Space != "":
			v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s, the space %s: the engine names no brick of a space", engineZone, imported, below.Space))
		case imported != kernel && !below.API:
			v = append(v, fmt.Sprintf("%s/zone.yaml: imports %s: the engine stands on the kernel and the APIs alone", engineZone, imported))
		}
	}
	return v
}

// invariant: from outside the spaces, a brick of a space is named by one file, and by the proofs. A presenter of the
// command line reads the documents of a contract, which names no brick it could ask.
func (t Tree) handed() []string {
	var v []string
	presenters := path.Join(t.face(), "presentation/presenter") + "/"
	for _, file := range t.zoneFiles(isGo) {
		if t.Zones[t.zoneOf(file)].Space != "" || t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			if isLocal && inside == path.Dir(coreFile) && !t.Zones[t.zoneOf(file)].Program {
				v = append(v, fmt.Sprintf("%s: imports %s: the composed core is a program's to import, and no unit below it", file, inside))
			}
			if strings.HasPrefix(file, presenters) && strings.HasSuffix(inside, "/contract") {
				continue
			}
			if space := t.Zones[t.zoneOf(inside)].Space; isLocal && space != "" {
				v = append(v, fmt.Sprintf("%s: imports %s, a brick of the space %s: only `%s` names the bricks of the spaces", file, inside, space, coreFile))
			}
		}
	}
	return v
}

// value: what an API zone may hold beside its flat surface: the same API for the other language, and its cases.
var surfaceHolds = []string{"package", marker}

func (t Tree) surfaces() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		zone := t.Zones[zonePath]
		for _, held := range zone.Holds {
			if zone.API && !slices.Contains(surfaceHolds, held) {
				v = append(v, fmt.Sprintf("%s/zone.yaml: holds %s: an API is a surface and holds no holder; what holds a part is the engine's", zonePath, held))
			}
		}
	}
	return v
}

// value: the adapters that still reach a real system outside its one door, each to come behind it, by its folder or
// by its one file; a line leaves when its adapter does.
var stillOutside = map[string]string{
	"app/engine/engine.go":                               "write",
	"core/machine/machine/internal/infrastructure/tart":  "os/exec",
	"core/machine/setting/internal/infrastructure/files": "write",
	"core/engine/engine/internal/infrastructure/files":   "write",
}

var writes = regexp.MustCompile(`\bos\.(WriteFile|Create|CreateTemp|OpenFile|Mkdir|MkdirAll|MkdirTemp|Remove|RemoveAll|Rename|Symlink|Chmod)\(`)

// invariant: product code reaches a real system through one door each. A proof is no product code.
func (t Tree) doors() []string {
	var v []string
	used := map[string]bool{}
	for _, file := range t.zoneFiles(isGo) {
		if _, zoned := t.Zones[t.zoneOf(file)]; !zoned || t.proof(file) {
			continue
		}
		dir := path.Dir(file)
		within := func(door string) bool { return strings.HasPrefix(dir+"/", door+"/") }
		open := func(reach string) bool {
			for _, place := range []string{file, dir} {
				if stillOutside[place] == reach {
					used[place] = true
					return true
				}
			}
			return false
		}
		for _, imported := range t.imports(file) {
			switch {
			case imported == "os/exec" && !within(systemDoor) && !open("os/exec"):
				v = append(v, fmt.Sprintf("%s: imports os/exec: a program is run behind %s alone", file, systemDoor))
			case (imported == "net" || imported == "net/http") && !within(linkDoor) && !t.listens(file):
				v = append(v, fmt.Sprintf("%s: imports %s: the network is opened under %s, by the face that listens and by the connector that asks it alone", file, imported, linkDoor))
			case imported == "database/sql" && !within(memoryDoor):
				v = append(v, fmt.Sprintf("%s: imports database/sql: the database is opened under %s alone", file, memoryDoor))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := writes.Find(raw); said != nil && !within(systemDoor) && !open("write") {
			v = append(v, fmt.Sprintf("%s: says %s a file is written behind %s alone", file, strings.TrimSuffix(string(said), "(")+":", systemDoor))
		}
	}
	for _, dir := range slices.Sorted(maps.Keys(stillOutside)) {
		if _, err := fs.Stat(t.FS, dir); err == nil && !used[dir] {
			v = append(v, fmt.Sprintf("%s: listed as still outside its door, and reaches no real system: its line leaves the list", dir))
		}
	}
	return v
}

// value: whether a file is of the face of a program that listens, its engine, or of the one connector of the command
// line that asks it through its socket.
func (t Tree) listens(file string) bool {
	zone := t.zoneOf(file)
	return t.Zones[zone].Program && (strings.HasPrefix(file, zone+"/engine/") || strings.HasPrefix(file, path.Join(zone, cliFace, connector)+"/"))
}

// value: the folders an extension never holds: the custody of a secret, and a chain of steps over what is kept.
var ownersAlone = []string{"vault", "migrations"}

func (t Tree) kept() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, file := range t.files(brickPath, func(string) bool { return true }) {
			for _, segment := range strings.Split(path.Dir(strings.TrimPrefix(file, brickPath+"/")), "/") {
				if slices.Contains(ownersAlone, segment) {
					v = append(v, fmt.Sprintf("%s: an extension keeps nothing only the owner can redo: a folder `%s` is the engine's", file, segment))
				}
			}
		}
	}
	return v
}

var claimsLockdown = regexp.MustCompile(`(?m)^lockdown\s*:`)

func (t Tree) lockdown() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		for _, file := range t.files(zonePath+"/images", func(name string) bool { return path.Ext(name) == ".yaml" }) {
			if raw, _ := fs.ReadFile(t.FS, file); claimsLockdown.Match(raw) {
				v = append(v, fmt.Sprintf("%s: says `lockdown`: the proof of lockdown is the hypervisor's, and the document of an image never claims it", file))
			}
		}
	}
	return v
}

// value: the folders that hold a display: the TypeScript of the desktop app of a program.
func (t Tree) faceFolders() []string {
	var faces []string
	for _, brickPath := range t.brickPaths() {
		if _, err := fs.Stat(t.FS, brickPath+"/desktop/src"); err == nil {
			faces = append(faces, brickPath+"/desktop/src")
		}
	}
	return faces
}

func (t Tree) faces() []string {
	var v []string
	for _, facePath := range t.hostPaths() {
		if !slices.Contains(programFaces, path.Base(facePath)) {
			v = append(v, fmt.Sprintf("%s: a program has three faces, %s: the window, the Guide and the menu bar are parts of the desktop", facePath, strings.Join(programFaces, ", ")))
		}
		for _, file := range t.files(facePath, func(string) bool { return true }) {
			if slices.Contains(strings.Split(path.Dir(file), "/"), "domain") {
				v = append(v, fmt.Sprintf("%s: a face holds no rule, so it holds no `domain/`: every rule is the core's", file))
			}
		}
	}
	for _, face := range t.faceFolders() {
		for _, file := range t.files(face, isScript) {
			for _, spec := range t.scriptImports(file) {
				inside := strings.TrimPrefix(spec, t.brickOf(spec)+"/")
				within := strings.TrimPrefix(file, face+"/")
				whole := !strings.Contains(within, "/") || strings.HasPrefix(within, "composition/")
				inbound := strings.HasPrefix(within, "infrastructure/inbound/")
				outbound := strings.HasPrefix(within, "infrastructure/outbound/")
				crosses := bridgeOf(file) != "" && strings.HasPrefix(spec, Legacy+"/")
				switch {
				case proves(file, spec), crosses:
				case of(shellAPI, spec) && !whole && !inbound && !outbound:
					v = append(v, fmt.Sprintf("%s: imports %s: the API of the shell is imported by `infrastructure/` and the composition alone; the application of a face knows no shell", file, spec))
				case of(renderer, spec) && !whole && !inbound:
					v = append(v, fmt.Sprintf("%s: imports %s: a page is drawn in `infrastructure/inbound` alone; the application of a face draws nothing, and what reaches out draws nothing", file, spec))
				case of(shellAPI, spec), of(renderer, spec):
				case !strings.HasPrefix(spec, face+"/") && !strings.HasPrefix(inside, "display/") && !strings.HasPrefix(spec, "node:") && t.zoneOf(spec) != "ui" && spec != scriptAPI:
					v = append(v, fmt.Sprintf("%s: imports %s: a face holds no rule; it imports a display, the API, ui, its own files, and what the runtime gives it to ask with", file, spec))
				}
			}
		}
	}
	return v
}

// value: the packages a face draws with and the ones it reaches its shell with, and the libraries of a test.
var (
	renderer      = []string{"react", "react-dom"}
	shellAPI      = []string{"@tauri-apps"}
	testLibraries = []string{"vitest", "@jterrazz/test", "@testing-library"}
)

// value: whether an import is one of a list of packages, or a path inside one.
func of(packages []string, spec string) bool {
	return slices.ContainsFunc(packages, func(name string) bool { return spec == name || strings.HasPrefix(spec, name+"/") })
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

func (t Tree) bridged() []string {
	var v []string
	reaches := map[string]bool{}
	for _, file := range t.zoneFiles(isScript) {
		for _, spec := range t.scriptImports(file) {
			switch bridge := bridgeOf(file); {
			case !strings.HasPrefix(spec, Legacy+"/"):
			case bridge == "":
				v = append(v, fmt.Sprintf("%s: imports %s: what is replaced is reached through a bridge of the table alone, and this file is in none", file, spec))
			default:
				reaches[bridge] = true
			}
		}
	}
	for _, bridge := range Bridges {
		if !strings.Contains(bridge.Path, "/infrastructure/outbound/") {
			v = append(v, fmt.Sprintf("%s: a bridge is an adapter that reaches out: a folder of `infrastructure/outbound`", bridge.Path))
		}
		if _, err := fs.Stat(t.FS, bridge.Path); err == nil && !reaches[bridge.Path] {
			v = append(v, fmt.Sprintf("%s: listed as a bridge to delete at the swap, and reaches nothing replaced: its line leaves the table", bridge.Path))
		}
	}
	return v
}

var (
	wireType = regexp.MustCompile(`(?m)^\s*export\s+(?:declare\s+)?(type|interface|enum|class)\s+(\w+)`)
	passedOn = regexp.MustCompile(`(?m)^\s*export\s+(?:type\s+)?(?:\*|\{[^}]*\})\s*from\b`)
)

// value: the adapters that stand in for an engine with content of their own, and reach nothing: each is one folder
// that fills the gateway of the engine. What the owner touches and the application never import one, so a page is
// written against the gateway and is the same page the day an engine answers it; the composition and the proofs of
// the front compose one.
var StandIns = []string{
	"app/desktop/src/infrastructure/outbound/demo",
}

// value: the stand-in of the table a path is in, empty for any other path.
func standInOf(p string) string {
	for _, standIn := range StandIns {
		if strings.HasPrefix(p+"/", standIn+"/") {
			return standIn
		}
	}
	return ""
}

func (t Tree) composedAlone() []string {
	var v []string
	for _, file := range t.zoneFiles(isScript) {
		for _, spec := range t.scriptImports(file) {
			standIn := standInOf(spec)
			front, _, _ := strings.Cut(standIn, "/infrastructure/")
			proofs := path.Dir(front) + "/specs/"
			if standIn != "" && standInOf(file) != standIn && !strings.HasPrefix(file, front+"/composition/") && !strings.HasPrefix(file, proofs) {
				v = append(v, fmt.Sprintf("%s: imports %s: what stands in for the engine is named by the composition alone, and everything else asks the gateway it fills", file, spec))
			}
			bridge := bridgeOf(spec)
			face, _, _ := strings.Cut(bridge, "/infrastructure/")
			if bridge != "" && bridgeOf(file) != bridge && !strings.HasPrefix(file, face+"/composition/") {
				v = append(v, fmt.Sprintf("%s: imports %s: a bridge is named by the composition alone, and everything else asks the gateway it fills", file, spec))
			}
		}
	}
	for _, bridge := range Bridges {
		face, _, _ := strings.Cut(bridge.Path, "/infrastructure/")
		files := t.files(bridge.Path, isScript)
		fills := false
		for _, file := range files {
			if strings.Contains(file, ".test.") || strings.Contains(file, "/__tests__/") {
				continue
			}
			fills = fills || slices.ContainsFunc(t.scriptImports(file), func(spec string) bool { return strings.HasPrefix(spec, face+"/application/gateway/") })
			raw, _ := fs.ReadFile(t.FS, file)
			for _, said := range wireType.FindAllStringSubmatch(string(raw), -1) {
				v = append(v, fmt.Sprintf("%s: exports %s %s: a bridge fills a gateway of the application and exports no type of the wire", file, said[1], said[2]))
			}
			if passedOn.Match(raw) {
				v = append(v, fmt.Sprintf("%s: exports from another file: a bridge fills a gateway of the application and exports no type of the wire", file))
			}
		}
		if len(files) > 0 && !fills {
			v = append(v, fmt.Sprintf("%s: fills no gateway: a bridge is an adapter of what `application/gateway` declares", bridge.Path))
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
				v = append(v, fmt.Sprintf("%s: imports %s: a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter", file, strings.Trim(said, `'"`)))
			}
		}
	}
	return v
}

var (
	generatedType = regexp.MustCompile(`(?m)^export (?:interface|type) (\w+)`)
	declaredType  = regexp.MustCompile(`(?m)^\s*(?:export\s+)?(?:declare\s+)?(?:interface|type|class|enum)\s+(\w+)`)
)

// value: whether a TypeScript file is written by a generator: the types of a display, and what says so in its name.
func generated(file string) bool {
	return strings.HasSuffix(file, "/display/contract.ts") || strings.Contains(file, ".generated.")
}

// invariant: a type a generator writes for TypeScript is declared by hand in no display, no face and no twin of the
// API. A brick written in TypeScript owns its shapes, and is not read. A rule cannot see a rule copied into another
// language; it sees the copy of a shape, which is where such a copy starts.
func (t Tree) twins() []string {
	var v []string
	owner := map[string]string{}
	scripts := t.zoneFiles(isScript)
	for _, file := range scripts {
		if generated(file) {
			raw, _ := fs.ReadFile(t.FS, file)
			for _, match := range generatedType.FindAllStringSubmatch(string(raw), -1) {
				owner[match[1]] = file
			}
		}
	}
	for _, file := range scripts {
		if generated(file) || t.Bricks[t.brickOf(file)].Language == "typescript" {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, match := range declaredType.FindAllStringSubmatch(string(raw), -1) {
			if from, twin := owner[match[1]]; twin {
				v = append(v, fmt.Sprintf("%s: declares %s, which %s is handed generated from Go: a shape has one owner, and TypeScript imports the generated type", file, match[1], from))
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
				slices.ContainsFunc(libraries[imported], func(place string) bool { return file == place || strings.HasPrefix(file, place+"/") })
			switch {
			case strings.HasPrefix(imported, "unreadable: "):
				v = append(v, file+": "+imported)
			case isLocal && t.zoneOf(inside) == "" && inside != path.Dir(coreFile) && !(t.proof(file) && strings.HasPrefix(inside, marker+"/")):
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

// invariant: a migration is a noun of the product, the steps of the brick `migrations`; what points back is the
// verb, said of code that came from somewhere.
var unspoken = regexp.MustCompile(`(?i)\b(legacy|today|todays|migrat(e|es|ed|ing)|stations?|rooms|worlds)\b`)

// value: a command the command line gave up, said as a person would type it.
var retiredNoun = regexp.MustCompile(`(?i)\b(room|world)\b`)

var typedRetired = regexp.MustCompile("`spwn (help|version)\\b")

// value: the two words the Agent space gave up for the closed place an agent works in, in the singular: no page, no
// declaration and no folder says one. Code is left alone, where the same letters name what a core is composed with.
var (
	gaveUp  = []string{"room", "rooms", "world", "worlds"}
	givenUp = regexp.MustCompile(`\b(room|world)\b`)
)

// value: the records of the reference the desktop is measured against, and the differences decided from them: a
// record holds what the reference said, words given up since included, and a difference names each word it replaces.
var Recorded = []string{
	"app/desktop/specs/website/measure/reference",
	"app/desktop/specs/website/measure/__setup__/states.ts",
}

func recorded(p string) bool {
	return slices.ContainsFunc(Recorded, func(r string) bool { return p == r || strings.HasPrefix(p, r+"/") })
}

// value: what names a thing the released engine owns: its folders, its variables, its bundle, its keychain service
// and its hypervisor's home.
var releasedOwns = regexp.MustCompile("(?:^|[^A-Za-z0-9_.-])(station/)|(/station)\\b|(STATION_)|(com\\.jterrazz\\.station)|(TART_HOME)|(?:^|[^A-Za-z0-9_-])(\\.tart)\\b|(\"station\")")

// value: a label under the released Spwn's bundle; `next` alone is this tree's.
var releasedLabel = regexp.MustCompile(`com\.jterrazz\.spwn\.([A-Za-z0-9-]+)`)

// invariant: the adapter that reads the released engine's machines, a folder `replaced`, and the bridges are where
// the new tree is allowed to name what the released engine owns.
func (t Tree) unshared() []string {
	var v []string
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		if bridgeOf(file) != "" || slices.Contains(strings.Split(file, "/"), "replaced") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		said := ""
		if found := releasedOwns.FindStringSubmatch(string(raw)); found != nil {
			said = strings.Join(found[1:], "")
		}
		for _, label := range releasedLabel.FindAllStringSubmatch(string(raw), -1) {
			if said == "" && label[1] != "next" {
				said = label[0]
			}
		}
		if said != "" {
			v = append(v, fmt.Sprintf("%s: names %q, which the released engine owns: the engine of this tree shares nothing with it", file, said))
		}
	}
	return v
}

func (t Tree) silent() []string {
	var v []string
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		raw, _ := fs.ReadFile(t.FS, file)
		if recorded(file) {
			continue
		}
		if said := unspoken.FindString(string(raw)); said != "" && bridgeOf(file) == "" {
			v = append(v, fmt.Sprintf("%s: says %q, and the skeleton never points back", file, said))
		}
	}
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		for _, segment := range strings.Split(file, "/") {
			if slices.Contains(gaveUp, strings.TrimSuffix(segment, path.Ext(segment))) {
				v = append(v, fmt.Sprintf("%s: is under a folder named `%s`, a word the product gave up", file, segment))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if recorded(file) {
			continue
		}
		if said := givenUp.FindString(string(raw)); said != "" && !isCode(file) && bridgeOf(file) == "" {
			v = append(v, fmt.Sprintf("%s: says %q, a word the product gave up", file, said))
		}
		if said := retiredNoun.FindString(string(raw)); said != "" && !isCode(file) && bridgeOf(file) == "" {
			v = append(v, fmt.Sprintf("%s: says %q, a noun the Agent space gave up: a page says a sandbox", file, said))
		}
		if said := typedRetired.FindString(string(raw)); said != "" && !isCode(file) && bridgeOf(file) == "" {
			v = append(v, fmt.Sprintf("%s: says %s`, a command the command line gave up: the help and the version are options", file, said))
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
		if file != MapPage && bridgeOf(file) == "" && strings.Contains(string(raw), Legacy) {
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
		switch other, taken := owner[p]; {
		case taken:
			v = append(v, fmt.Sprintf("%s: %s is listed twice, for %s and for %s", Migration, p, other, origin.Destination))
		case p != path.Clean(p) || !fs.ValidPath(p) || t.brickOf(p) != "" || strings.HasPrefix(p+"/", t.Product.Laws+"/"):
			v = append(v, fmt.Sprintf("%s: %s is not a path outside the skeleton, from the root", Migration, p))
		case err != nil && !strings.HasPrefix(p, "@"):
			v = append(v, fmt.Sprintf("%s: %s does not exist", Migration, p))
		case origin.Destination == Deleted && origin.Because == "":
			v = append(v, fmt.Sprintf("%s: %s is deleted, and the row does not say why", Migration, p))
		case origin.Destination != Deleted && t.Kind(origin.Destination) == "":
			v = append(v, fmt.Sprintf("%s: %s goes to %s, which is no brick, no zone, no face, no unit of the skeleton, and not `%s`", Migration, p, origin.Destination, Deleted))
		}
		owner[p] = origin.Destination
	}
	return v
}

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

// value: every folder of what is replaced that has no row: a folder is placed by its own row, or by a row for every
// folder it holds; a file follows its folder.
func (t Tree) unplaced(p string) []string {
	if _, placed := t.Row(p); placed {
		return nil
	}
	var missing []string
	whole := true
	for _, entry := range t.entries(p) {
		if entry.IsDir() {
			child := p + "/" + entry.Name()
			found := t.unplaced(child)
			whole = whole && slices.Equal(found, []string{child})
			missing = append(missing, found...)
		}
	}
	if whole {
		return []string{p}
	}
	return missing
}

func (t Tree) placed() []string {
	var v []string
	for _, p := range t.unplaced(Legacy) {
		if _, err := fs.Stat(t.FS, p); err == nil {
			v = append(v, fmt.Sprintf("%s: %s has no row: it goes to a unit of the skeleton, or it is `%s` with its reason", Migration, p, Deleted))
		}
	}
	return v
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

// value: the adapter a folder of the infrastructure layer belongs to.
func adapter(dir string) string {
	inside, found := strings.CutPrefix(dir, "internal/infrastructure/")
	if !found {
		return ""
	}
	name, _, _ := strings.Cut(inside, "/")
	return name
}
