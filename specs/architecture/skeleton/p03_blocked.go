package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

var ruleP03 = Rule{ID: "P-03", Name: "the blocks of a page are one list", Protects: "the desktop app draws what the kernel writes and nothing else: each kind of block is written by `core/kernel/page`, read by `@spwn/extension` under the same word, and declared by no face, which declares no document, no read of a page and no tree of its own either", Check: Tree.blocked}

var blockKind = regexp.MustCompile(`\) block\(\) string\s*\{ return "(\w+)" \}`)

var ownShape = regexp.MustCompile(`(?m)^export type (Block|PageDocument|Cell|Action|PageRead|Navigation|NavigationEntry|NavigationGroup|NavigationPlace|NavigationInbox|NavigationNote|NavigationUnread|NavigationBack|NavigationWaiting) =`)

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
