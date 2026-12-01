package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleL21 = Rule{ID: "L-21", Name: "a far call that takes a path says which of its inputs is one of this Mac", Protects: "a paired Mac never makes the Mac that answers read, write or remember one of its own files, folders or projects: a far call whose input is a path, a folder, a project, a file, a workspace or a URL declares `Here`, or this rule names why it is not one", Check: Tree.pathed}

// value: the words an input is named or described by that may name a place of the Mac that answers.
var placeWords = []string{"path", "folder", "project", "file", "workspace", "url"}

// value: the far calls whose input looks like a place and is not one of the Mac that answers, each with why; a call is
// written here only once its input was read and judged.
var notAPlace = map[string]string{
	"agents.list":   "`--project` is a name of `projects list`, matched against the projects the registry holds, never opened as a path",
	"projects.show": "`<project>` is a name of `projects list`, matched against the projects the registry holds, never opened as a path",
	"ports.declare": "`--url` is the address a route is reached at, kept in the machine's table and never opened by this Mac",
}

// invariant: every far call with an input named or described as a place declares `Here` (the list `here` of its
// brick) or is written in `notAPlace` with its reason; a call under `here` is under `far`; a written exemption names a
// far call that still has such an input.
func (t Tree) pathed() []string {
	var v []string
	exempted := map[string]bool{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Far && takesAPlace(c.Inputs) {
					exempted[c.Call] = true
					if _, judged := notAPlace[c.Call]; !judged {
						v = append(v, fmt.Sprintf("%s/extension.yaml: %s is reached from a paired Mac and takes a place: an extension cannot say `Here` in its manifest yet, so its reason is written in `notAPlace` or the call is not far", brickPath, c.Call))
					}
				}
			}
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		for _, name := range p.Here {
			if !slices.Contains(p.Far, name) {
				v = append(v, fmt.Sprintf("%s: says %s names a path of the Mac that answers, and it is not under `far`: only a far call is refused a path", declaration, name))
			}
		}
		for _, name := range p.Far {
			if !takesAPlace(p.Inputs[name]) {
				continue
			}
			exempted[name] = true
			_, judged := notAPlace[name]
			if !judged && !slices.Contains(p.Here, name) {
				v = append(v, fmt.Sprintf("%s: %s is reached from a paired Mac and takes a place of the Mac that answers: declare `Here` on it and list it under `here`, or write why it is none in `notAPlace`", declaration, name))
			}
		}
	}
	for _, name := range slices.Sorted(func(yield func(string) bool) {
		for name := range notAPlace {
			if !yield(name) {
				return
			}
		}
	}) {
		if !exempted[name] && t.OwnerOf(name) != "" {
			v = append(v, fmt.Sprintf("specs/architecture/skeleton/l21_pathed.go: exempts %s, which is no far call that takes a place: remove its line", name))
		}
	}
	return v
}

// value: whether an input of a call is named or described as a place: by its name, by the noun it names (`of`), or by
// the kind of value it takes.
func takesAPlace(inputs []Input) bool {
	return slices.ContainsFunc(inputs, func(in Input) bool {
		return in.Takes == "path" || in.Takes == "url" || slices.ContainsFunc(placeWords, func(word string) bool {
			return strings.Contains(in.Name, word) || strings.Contains(in.Of, word)
		})
	})
}
