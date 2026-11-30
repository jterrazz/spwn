package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

var ruleP04 = Rule{ID: "P-04", Name: "the tree is one shape in both languages", Protects: "a face draws the tree the engine answered: each shape of the tree is written by `core/kernel/page` and read by `@spwn/extension` under the same keys, each optional on both sides or on neither and of one type, so a key one side changes is changed on the other in the same change", Check: Tree.treed}

var scriptKey = regexp.MustCompile(`(?m)^    readonly (\w+)\??:`)

var scriptField = regexp.MustCompile(`(?m)^    readonly (\w+)(\??): (.+);$`)

var goField = regexp.MustCompile("(?m)^\\t\\w+\\s+(\\S+)\\s+`json:\"([a-z]+)(,omitempty)?\"`")

var spacesOf = regexp.MustCompile(`Record<Space, (.+?)>>`)

var // value: each shape of the tree, by the name the kernel writes it under and the name the package reads it under.
treeShapes = [][2]string{
	{"Note", "NavigationNote"}, {"Entry", "NavigationEntry"}, {"Unread", "NavigationUnread"}, {"Group", "NavigationGroup"},
	{"Back", "NavigationBack"}, {"Place", "NavigationPlace"}, {"Inbox", "NavigationInbox"}, {"Waiting", "NavigationWaiting"},
	{"Navigation", "Navigation"}, {"Line", "PageLine"}, {"Listed", "ListedPage"},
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

const treeFile = pageBrick + "/navigation.go"

const goShape = `(?s)type %s struct \{(.*?)\n\}`

const scriptShape = `(?s)\nexport type %s = ([^{\n]*)\{\n(.*?)\n\};`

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
