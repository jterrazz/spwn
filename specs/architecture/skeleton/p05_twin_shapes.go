package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"regexp"
	"slices"
	"strings"
)

var ruleP05 = Rule{ID: "P-05", Name: "a block and a page are one shape in both languages", Protects: "a face draws the blocks and lists the pages the engine wrote: each block `core/kernel/page` writes, and a page as `machines.show` and `extensions.list` list it, is read by `@spwn/extension` under the same keys, each optional on both sides or on neither, so a key one side changes is changed on the other in the same change; a block or a page one side writes and the other does not read differs too", Check: Tree.twinShapes}

const machinesContract = "core/machine/machine/contract"

// value: the contracts that write a page, as `machines.show` and `extensions.list` list it.
var pageWriters = []string{machinesContract, "core/engine/engine/contract"}

var blockType = regexp.MustCompile(`\((\w+)\) block\(\) string\s*\{ return "(\w+)" \}`)

var goKey = regexp.MustCompile("`json:\"(\\w+)(,omitempty)?\"`")

var scriptMember = regexp.MustCompile(`readonly (\w+)(\??):`)

var scriptNested = regexp.MustCompile(`\{[^{}]*\}`)

var scriptPage = regexp.MustCompile(`(?s)\nexport type Page = (\{\n.*?\n\});`)

// value: the Go written by the non-test files of a folder, one after the other.
func (t Tree) goSource(folder string) string {
	written := ""
	for _, source := range t.files(folder, isGo) {
		if !strings.HasSuffix(source, "_test.go") {
			raw, _ := fs.ReadFile(t.FS, source)
			written += "\n" + string(raw)
		}
	}
	return written
}

// value: the keys a struct of Go writes, each with whether it may be left out; false when the struct is not there.
func goKeys(source, name string) (map[string]bool, bool) {
	body := regexp.MustCompile(`(?s)(?:\n\t|\ntype )` + name + ` struct \{(.*?)\n\t?\}`).FindStringSubmatch(source)
	if body == nil {
		return nil, false
	}
	keys := map[string]bool{}
	for _, tag := range goKey.FindAllStringSubmatch(body[1], -1) {
		keys[tag[1]] = tag[2] != ""
	}
	return keys, true
}

// value: the keys an object of TypeScript reads at its own level, each with whether it may be left out.
func scriptKeys(object string) map[string]bool {
	inner := strings.TrimSpace(object)
	inner = strings.TrimSuffix(strings.TrimPrefix(inner, "{"), "}")
	for scriptNested.MatchString(inner) {
		inner = scriptNested.ReplaceAllString(inner, "_")
	}
	keys := map[string]bool{}
	for _, key := range scriptMember.FindAllStringSubmatch(inner, -1) {
		keys[key[1]] = key[2] == "?"
	}
	return keys
}

func leftOut(optional bool) string {
	if optional {
		return "optional"
	}
	return "required"
}

// value: what differs between a shape the package reads and the one Go writes: the keys, then which may be left out.
func sameShape(read, readBy string, reading map[string]bool, written, writer string, writing map[string]bool) []string {
	reads, writes := slices.Sorted(maps.Keys(reading)), slices.Sorted(maps.Keys(writing))
	if !slices.Equal(reads, writes) {
		return []string{fmt.Sprintf("%s: %s reads the keys %v, and `%s` of %s writes %v: it is one shape in both languages", readBy, read, reads, written, writer, writes)}
	}
	var v []string
	for _, key := range reads {
		if reading[key] != writing[key] {
			v = append(v, fmt.Sprintf("%s: %s reads `%s` as %s, and `%s` of %s writes it as %s: it is one shape in both languages", readBy, read, key, leftOut(reading[key]), written, writer, leftOut(writing[key])))
		}
	}
	return v
}

// invariant: a face draws the blocks and lists the pages the engine wrote, key for key: each block the kernel writes
// is read by `@spwn/extension` under the same keys, each optional on both sides or on neither, and so is a page as
// `machines.show` and `extensions.list` list it, so a key one side changes is changed on the other in the same change.
// A block or a page one side writes and the other does not read is a shape that differs too.
func (t Tree) twinShapes() []string {
	var v []string
	kernel := t.goSource(pageBrick)
	script := scriptSource(t.FS)
	members := map[string]string{}
	if union := scriptBlocks.FindStringSubmatch(script); union != nil {
		for _, member := range strings.Split(union[1], "\n    | ") {
			member = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(member), "|"))
			if kind := scriptKind.FindStringSubmatch(member); kind != nil {
				members[kind[1]] = member
			}
		}
	}
	for _, block := range blockType.FindAllStringSubmatch(kernel, -1) {
		member, read := members[block[2]]
		writing, written := goKeys(kernel, block[1])
		switch {
		case !read:
			v = append(v, fmt.Sprintf("%s: reads no block `%s`, which %s writes: every block is one shape in both languages", scriptEntry, block[2], pageBrick))
			continue
		case !written:
			v = append(v, fmt.Sprintf("%s: writes the block `%s` as `%s`, whose keys no struct of its own says: a block is one shape in both languages", pageBrick, block[2], block[1]))
			continue
		}
		reading := scriptKeys(member)
		delete(reading, "kind")
		v = append(v, sameShape("the block `"+block[2]+"`", scriptEntry, reading, block[1], pageBrick, writing)...)
	}
	page := scriptPage.FindStringSubmatch(script)
	if page == nil {
		v = append(v, fmt.Sprintf("%s: reads no `Page`, which %v write: a page is one shape in both languages", scriptEntry, pageWriters))
	}
	for _, writer := range pageWriters {
		writing, written := goKeys(t.goSource(writer), "Page")
		switch {
		case !written:
			v = append(v, fmt.Sprintf("%s: writes no `Page`, which %s reads: a page is one shape in both languages", writer, scriptEntry))
		case page != nil:
			v = append(v, sameShape("`Page`", scriptEntry, scriptKeys(page[1]), "Page", writer, writing)...)
		}
	}
	return v
}
