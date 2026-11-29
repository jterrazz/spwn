package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// value: the six patterns a page is laid out in; the folder a presenter is written in, and the one a coded body is.
var pagePatterns = []string{"dashboard", "table", "object", "gallery", "document", "settings"}

const (
	presenters = "page"
	bodies     = "display"
)

// invariant: a page is blocks or code, never both and never a tab. A unit says neither `tabs` nor `glances`; a page a
// living extension gives says one of the six patterns, a call the extension gives, and who draws its body: blocks, by
// a presenter in Go under `page/`, or code, by the file of `display/` it names. A body no page names, a `display/`
// beside no coded page, a presenter beside no page of blocks, and TypeScript anywhere else in an extension are
// refused; a presenter is handed an answer and imports the API and the contract of its own unit alone.
func (t Tree) paged() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		declaration := brickPath + "/" + brick.Declaration()
		codes := brick.Publishes.Pages
		blocks := false
		retired := len(brick.Publishes.Tabs) + len(brick.Publishes.Glances)
		if m := brick.Extension; m != nil {
			retired += len(m.Tabs) + len(m.Glances)
			codes = nil
			declaration = brickPath + "/extension.yaml"
			seen := map[string]bool{}
			for _, shown := range m.Pages {
				if m.Status != "living" {
					continue
				}
				switch {
				case seen[shown.ID]:
					v = append(v, fmt.Sprintf("%s: gives the page %s twice", declaration, shown.ID))
				case !slices.Contains(pagePatterns, shown.Pattern):
					v = append(v, fmt.Sprintf("%s: the page %s is laid out in %q, which is none of %v", declaration, shown.ID, shown.Pattern, pagePatterns))
				case !slices.Contains(m.Calls, shown.Call):
					v = append(v, fmt.Sprintf("%s: the page %s is answered by %q, which is no call the extension gives", declaration, shown.ID, shown.Call))
				case shown.Blocks && shown.Code != "":
					v = append(v, fmt.Sprintf("%s: the page %s is blocks and code together: its body has one author", declaration, shown.ID))
				case !shown.Blocks && shown.Code == "":
					v = append(v, fmt.Sprintf("%s: the page %s is neither blocks nor code: nothing draws its body", declaration, shown.ID))
				case shown.Code != "" && !t.holds(path.Join(brickPath, bodies, shown.Code+".ts")):
					v = append(v, fmt.Sprintf("%s: the page %s is drawn by the code %s, and %s/%s.ts is not there", declaration, shown.ID, shown.Code, bodies, shown.Code))
				}
				seen[shown.ID] = true
				blocks = blocks || shown.Blocks
				if shown.Code != "" {
					codes = append(codes, shown.Code)
				}
			}
		}
		if retired > 0 {
			v = append(v, fmt.Sprintf("%s: says `tabs` or `glances`: a page replaced both, and says who draws its body", declaration))
		}
		for _, file := range t.files(path.Join(brickPath, bodies), isScript) {
			name := strings.TrimSuffix(path.Base(file), path.Ext(file))
			if generated(file) || strings.Contains(file, ".test.") || slices.Contains(codes, name) {
				continue
			}
			v = append(v, fmt.Sprintf("%s: a body no page of its unit names: a coded page is declared, and a page of blocks holds no TypeScript", file))
		}
		if brick.Extension == nil {
			continue
		}
		for _, file := range t.files(brickPath, isScript) {
			if !strings.HasPrefix(file, path.Join(brickPath, bodies)+"/") {
				v = append(v, fmt.Sprintf("%s: the TypeScript of an extension lives in `%s/` alone, as the body of a coded page", file, bodies))
			}
		}
		for _, file := range t.files(path.Join(brickPath, presenters), isGo) {
			if t.proof(file) {
				continue
			}
			if !blocks {
				v = append(v, fmt.Sprintf("%s: a presenter, and no page of its extension is blocks", file))
			}
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				if isLocal && inside != api && inside != path.Join(brickPath, "contract") {
					v = append(v, fmt.Sprintf("%s: imports %s: a presenter is handed an answer and folds it into a document; it imports the API (%s) and the contract of its own unit", file, inside, api))
				}
			}
		}
	}
	return v
}

// value: whether a file is there.
func (t Tree) holds(file string) bool {
	_, err := fs.Stat(t.FS, file)
	return err == nil
}

// value: one key of the envelope `--json` answers in: what it holds, and whether it may be empty.
type Slot struct {
	Key   string `yaml:"key"`
	Holds string `yaml:"holds"`
	Empty bool   `yaml:"empty"`
}

// value: the two keys of the envelope, in their order, and the brick that writes it.
var envelopeKeys = []string{"data", "citation"}

const envelopeWriter = kernel + "/command"

// invariant: `--json` answers one envelope, reserved before any presenter is written: `data`, the document the call
// answered, never empty, then `citation`, where a person reads the same thing, which may be empty. The command line
// declares the two keys, each with what it holds, and the one brick that writes an answer says both on the wire, so
// the day a citation is printed no reader of `--json` breaks.
func (t Tree) enveloped() []string {
	var v []string
	file := path.Join(t.face(), messagesFile)
	slots := t.sayings().Envelope
	keys := make([]string, len(slots))
	for i, slot := range slots {
		keys[i] = slot.Key
		if strings.TrimSpace(slot.Holds) == "" {
			v = append(v, fmt.Sprintf("%s: the key `%s` of the envelope does not say what it holds", file, slot.Key))
		}
		if slot.Empty != (slot.Key == "citation") {
			v = append(v, fmt.Sprintf("%s: the key `%s` of the envelope says it may be empty: %v; `data` is never empty, and `citation` may be", file, slot.Key, slot.Empty))
		}
	}
	if !slices.Equal(keys, envelopeKeys) {
		v = append(v, fmt.Sprintf("%s: the envelope of `--json` holds the keys %v: it is %v, in that order, and nothing else", file, keys, envelopeKeys))
	}
	written := ""
	for _, source := range t.files(envelopeWriter, isGo) {
		if !t.proof(source) && !strings.HasSuffix(source, "_test.go") {
			raw, _ := fs.ReadFile(t.FS, source)
			written += string(raw)
		}
	}
	for _, key := range envelopeKeys {
		if !strings.Contains(written, "`json:\""+key+"\"`") {
			v = append(v, fmt.Sprintf("%s: writes no key `%s`: what answers `--json` writes the envelope, %v, and `citation` is null until one is printed", envelopeWriter, key, envelopeKeys))
		}
	}
	if shape := envelopeShape.FindStringSubmatch(written); shape != nil {
		var tags []string
		for _, tag := range jsonTag.FindAllStringSubmatch(shape[1], -1) {
			tags = append(tags, tag[1])
		}
		if !slices.Equal(tags, envelopeKeys) {
			v = append(v, fmt.Sprintf("%s: its envelope writes the keys %v: it is %v, in that order, and nothing else", envelopeWriter, tags, envelopeKeys))
		}
	}
	for _, wrote := range jsonWrite.FindAllStringSubmatch(written, -1) {
		if !strings.HasPrefix(wrote[1], "envelope{") && !strings.HasPrefix(wrote[1], "failed(") {
			v = append(v, fmt.Sprintf("%s: writes `%s` as JSON outside the envelope: every answer of `--json` is `envelope{...}`, and a failure is the one document `failed(...)` forms", envelopeWriter, wrote[1]))
		}
	}
	if encoders := strings.Count(written, "json.NewEncoder(") + strings.Count(written, "json.MarshalIndent("); encoders > 1 {
		v = append(v, fmt.Sprintf("%s: encodes JSON in %d places: one function writes every answer of `--json`", envelopeWriter, encoders))
	}
	return v
}

var (
	envelopeShape = regexp.MustCompile(`(?s)type envelope struct \{(.*?)\n\}`)
	jsonTag       = regexp.MustCompile("`json:\"([a-z]+)[\",]")
	jsonWrite     = regexp.MustCompile(`writeJSON\([\w.]+, ([^\n]*)\)`)
	blockKind     = regexp.MustCompile(`\) block\(\) string\s*\{ return "(\w+)" \}`)
	scriptBlocks  = regexp.MustCompile(`(?s)\nexport type Block =(.*?);\n\n`)
	scriptKind    = regexp.MustCompile(`readonly kind: '(\w+)'`)
	ownShape      = regexp.MustCompile(`(?m)^export type (Block|PageDocument|Cell|Action|PageRead|Navigation|NavigationEntry|NavigationGroup|NavigationPlace|NavigationInbox|NavigationNote|NavigationUnread|NavigationBack|NavigationWaiting) =`)
	scriptKey     = regexp.MustCompile(`(?m)^    readonly (\w+)\??:`)
	scriptField   = regexp.MustCompile(`(?m)^    readonly (\w+)(\??): (.+);$`)
	goField       = regexp.MustCompile("(?m)^\\t\\w+\\s+(\\S+)\\s+`json:\"([a-z]+)(,omitempty)?\"`")
	spacesOf      = regexp.MustCompile(`Record<Space, (.+?)>>`)
	// value: each shape of the tree, by the name the kernel writes it under and the name the package reads it under.
	treeShapes = [][2]string{
		{"Note", "NavigationNote"}, {"Entry", "NavigationEntry"}, {"Unread", "NavigationUnread"}, {"Group", "NavigationGroup"},
		{"Back", "NavigationBack"}, {"Place", "NavigationPlace"}, {"Inbox", "NavigationInbox"}, {"Waiting", "NavigationWaiting"},
		{"Navigation", "Navigation"}, {"Line", "PageLine"}, {"Listed", "ListedPage"},
	}
)

// value: a key of a shape as one side writes or reads it: whether it may be left out, and its type in the words of
// TypeScript, a list written `T[]`.
type treeKey struct {
	optional bool
	is       string
}

func (k treeKey) String() string {
	if k.optional {
		return "optional " + k.is
	}
	return "required " + k.is
}

func scriptType(written string) string {
	return strings.TrimSpace(strings.ReplaceAll(written, "readonly ", ""))
}

// value: the type of a field of Go in the words of TypeScript: a pointer is its value, a slice a list, a number one
// `number`, and a shape of the tree the name the package reads it under.
func goType(written string) string {
	written = strings.TrimPrefix(written, "*")
	if strings.HasPrefix(written, "[]") {
		return goType(written[2:]) + "[]"
	}
	switch written {
	case "string":
		return "string"
	case "bool":
		return "boolean"
	case "int", "int64", "float64":
		return "number"
	}
	for _, shape := range treeShapes {
		if shape[0] == written {
			return shape[1]
		}
	}
	return written
}

const (
	treeFile    = pageBrick + "/navigation.go"
	goShape     = `(?s)type %s struct \{(.*?)\n\}`
	scriptShape = `(?s)\nexport type %s = ([^{\n]*)\{\n(.*?)\n\};`
)

// invariant: the tree is one shape in both languages: each shape of it (a note, an entry, a group and why it was not
// read, a place and its way back, the inbox, what waits, the navigation, a page as it is listed and the line it reads)
// is written by the kernel and read by the package of the API under the same keys, each left out on one side exactly
// when it may be on the other (`omitempty`, `?`), and of the same type, so a face draws the tree the engine answered
// and a key one side changes is changed on the other in the same change.
func (t Tree) treed() []string {
	var v []string
	raw, _ := fs.ReadFile(t.FS, treeFile)
	script := scriptSource(t.FS)
	for _, shape := range treeShapes {
		written := regexp.MustCompile(fmt.Sprintf(goShape, shape[0])).FindStringSubmatch(string(raw))
		read := regexp.MustCompile(fmt.Sprintf(scriptShape, shape[1])).FindStringSubmatch(script)
		if written == nil && read == nil {
			continue
		}
		writes, reads := []string{}, []string{}
		writing, reading := map[string]treeKey{}, map[string]treeKey{}
		if written != nil {
			for _, tag := range jsonTag.FindAllStringSubmatch(written[1], -1) {
				writes = append(writes, tag[1])
			}
			for _, field := range goField.FindAllStringSubmatch(written[1], -1) {
				writing[field[2]] = treeKey{optional: field[3] != "", is: goType(field[1])}
			}
		}
		if read != nil {
			for _, key := range scriptKey.FindAllStringSubmatch(read[2], -1) {
				reads = append(reads, key[1])
			}
			for _, field := range scriptField.FindAllStringSubmatch(read[2], -1) {
				reading[field[1]] = treeKey{optional: field[2] == "?", is: scriptType(field[3])}
			}
			if spaces := spacesOf.FindStringSubmatch(read[1]); spaces != nil {
				reads = append(reads, threeSpaces...)
				for _, space := range threeSpaces {
					reading[space] = treeKey{is: scriptType(spaces[1])}
				}
			}
		}
		slices.Sort(writes)
		slices.Sort(reads)
		if !slices.Equal(writes, reads) {
			v = append(v, fmt.Sprintf("%s: `%s` reads the keys %v, and `%s` of %s writes %v: the tree is one shape in both languages", scriptEntry, shape[1], reads, shape[0], pageBrick, writes))
			continue
		}
		for _, key := range writes {
			w, r := writing[key], reading[key]
			if w.is != "" && r.is != "" && w != r {
				v = append(v, fmt.Sprintf("%s: `%s` reads `%s` as %s, and `%s` of %s writes it as %s: the tree is one shape in both languages", scriptEntry, shape[1], key, r, shape[0], pageBrick, w))
			}
		}
	}
	return v
}

const pageBrick = kernel + "/page"

// invariant: the blocks of a page are one list in every language: each kind the kernel writes is a kind the package
// of the API reads, and the reverse, and no face declares a block, a cell, an action, a document, a read of a page or
// a tree of its own: it imports them, so what a face needs is added to the kernel first, or it is not drawn.
func (t Tree) blocked() []string {
	var v []string
	var written []string
	for _, source := range t.files(pageBrick, isGo) {
		if strings.HasSuffix(source, "_test.go") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, source)
		for _, kind := range blockKind.FindAllStringSubmatch(string(raw), -1) {
			written = append(written, kind[1])
		}
	}
	var read []string
	if blocks := scriptBlocks.FindStringSubmatch(scriptSource(t.FS)); blocks != nil {
		for _, kind := range scriptKind.FindAllStringSubmatch(blocks[1], -1) {
			read = append(read, kind[1])
		}
	}
	slices.Sort(written)
	slices.Sort(read)
	written, read = slices.Compact(written), slices.Compact(read)
	for _, kind := range written {
		if !slices.Contains(read, kind) {
			v = append(v, fmt.Sprintf("%s: reads no block `%s`, which %s writes: the blocks are one list in both languages", scriptEntry, kind, pageBrick))
		}
	}
	for _, kind := range read {
		if !slices.Contains(written, kind) {
			v = append(v, fmt.Sprintf("%s: reads the block `%s`, which %s does not write: the blocks are one list in both languages", scriptEntry, kind, pageBrick))
		}
	}
	for _, source := range t.files("app", isScript) {
		raw, _ := fs.ReadFile(t.FS, source)
		for _, own := range ownShape.FindAllStringSubmatch(string(raw), -1) {
			v = append(v, fmt.Sprintf("%s: declares a `%s` of its own: a face imports it from `@spwn/extension`, and what it needs is added to %s first", source, own[1], pageBrick))
		}
	}
	return v
}

// value: the API of extensions in the other language: its folder, and the file its surface is read from.
const (
	scriptFolder = api + "/package"
	scriptEntry  = scriptFolder + "/src/index.ts"
)

var (
	scriptExport = regexp.MustCompile(`(?m)^export (?:async )?(type|interface|function|const) (\w+)`)
	scriptNumber = regexp.MustCompile(`(?m)^export const api = (\d+);$`)
)

// value: the exported surface of the API in the other language: every name its entry exports, each with what it is,
// sorted.
func ScriptSurface(fsys fs.FS) (string, error) {
	if _, err := fs.Stat(fsys, scriptEntry); err != nil {
		return "", err
	}
	var declared []string
	for _, exported := range scriptExport.FindAllStringSubmatch(scriptSource(fsys), -1) {
		declared = append(declared, exported[2]+" "+exported[1]+"\n")
	}
	slices.Sort(declared)
	return strings.Join(declared, ""), nil
}

// value: the source of the API in the other language: its entry and the files beside it, which the entry exports
// whole, one after the other.
func scriptSource(fsys fs.FS) string {
	folder := path.Dir(scriptEntry)
	entries, _ := fs.ReadDir(fsys, folder)
	source := ""
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".ts") {
			raw, _ := fs.ReadFile(fsys, path.Join(folder, entry.Name()))
			source += "\n" + string(raw) + "\n"
		}
	}
	return source
}

var scriptStranger = regexp.MustCompile(`(?m)^export (?:type )?(?:\*|\{[^}]*\}) from '(?:[^.]|\.[^/])`)

// value: the committed report of the surface in the other language.
const ScriptReport = scriptFolder + "/api.txt"

// invariant: the API has one number in both languages: the entry of `@spwn/extension` says the number the surface of
// `core/extension` is committed under, and its surface is read from the files beside that entry.
func (t Tree) twinned() []string {
	committed, _ := fs.ReadFile(t.FS, api+"/api.txt")
	number := 0
	if _, err := fmt.Sscanf(string(committed), "api: %d\n", &number); err != nil {
		return nil
	}
	raw, err := fs.ReadFile(t.FS, scriptEntry)
	if err != nil {
		return []string{fmt.Sprintf("%s: is not there: the API is given in both languages", scriptEntry)}
	}
	said := scriptNumber.FindStringSubmatch(string(raw))
	switch {
	case said == nil:
		return []string{fmt.Sprintf("%s: does not say `export const api = %d;`: the API has one number in both languages", scriptEntry, number)}
	case said[1] != strconv.Itoa(number):
		return []string{fmt.Sprintf("%s: says the API is %s, and %s/api.txt says %d: the API has one number in both languages", scriptEntry, said[1], api, number)}
	case scriptStranger.MatchString(scriptSource(t.FS)):
		return []string{fmt.Sprintf("%s: exports from another folder: the surface is read from the files beside the entry, name by name", scriptEntry)}
	}
	return nil
}
