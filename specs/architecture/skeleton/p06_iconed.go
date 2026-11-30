package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

var ruleP06 = Rule{ID: "P-06", Name: "a page says an icon of the list and a place of its own", Protects: "a face draws every extension apart and names none: the icons are one closed list, drawn by `core/kernel/page` and read by `@spwn/extension` word for word, and every page an extension gives or will give says one of them and its place in the tree, a number from 1 no other page of its space says", Check: Tree.iconed}

var kernelIcon = regexp.MustCompile(`(?m)^\t\w+Icon\s+Icon = "(\w+)"$`)

var scriptIcons = regexp.MustCompile(`(?m)^export type Icon =\s([^;]+);$`)

var scriptWord = regexp.MustCompile(`'(\w+)'`)

// value: the icons each language says, sorted: the ones `core/kernel/page` draws, and the ones the package of the API
// reads.
func (t Tree) icons() (drawn, read []string) {
	for _, source := range t.files(pageBrick, isGo) {
		if strings.HasSuffix(source, "_test.go") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, source)
		for _, icon := range kernelIcon.FindAllStringSubmatch(string(raw), -1) {
			drawn = append(drawn, icon[1])
		}
	}
	if union := scriptIcons.FindStringSubmatch(scriptSource(t.FS)); union != nil {
		for _, icon := range scriptWord.FindAllStringSubmatch(union[1], -1) {
			read = append(read, icon[1])
		}
	}
	slices.Sort(drawn)
	slices.Sort(read)
	return slices.Compact(drawn), slices.Compact(read)
}

// invariant: a face draws every extension apart and names none: the icons are one list in both languages, and every
// page an extension gives or will give says one of them and its place in the tree, a number from 1 that no other page
// of its space says.
func (t Tree) iconed() []string {
	var v []string
	drawn, read := t.icons()
	for _, icon := range drawn {
		if !slices.Contains(read, icon) {
			v = append(v, fmt.Sprintf("%s: reads no icon `%s`, which %s draws: the icons are one list in both languages", scriptEntry, icon, pageBrick))
		}
	}
	for _, icon := range read {
		if !slices.Contains(drawn, icon) {
			v = append(v, fmt.Sprintf("%s: reads the icon `%s`, which %s does not draw: the icons are one list in both languages", scriptEntry, icon, pageBrick))
		}
	}
	placed := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		m := t.Bricks[brickPath].Extension
		if m == nil {
			continue
		}
		declaration := brickPath + "/extension.yaml"
		for _, shown := range m.Pages {
			switch {
			case shown.Title == "":
				v = append(v, fmt.Sprintf("%s: the page %s says no title: the tree lists a page by its title", declaration, shown.ID))
			case !slices.Contains(drawn, shown.Icon):
				v = append(v, fmt.Sprintf("%s: the page %s says the icon %q, which is none of %v", declaration, shown.ID, shown.Icon, drawn))
			case shown.Order < 1:
				v = append(v, fmt.Sprintf("%s: the page %s says no order: a page says its place in the tree, from 1", declaration, shown.ID))
			}
			if shown.Order < 1 {
				continue
			}
			at := fmt.Sprintf("%s/%d", m.Space, shown.Order)
			if other, taken := placed[at]; taken {
				v = append(v, fmt.Sprintf("%s: the page %s is placed at %d, as the page %s: two pages of the space %s never tie", declaration, shown.ID, shown.Order, other, m.Space))
				continue
			}
			placed[at] = shown.ID + " of " + declaration
		}
	}
	return v
}
