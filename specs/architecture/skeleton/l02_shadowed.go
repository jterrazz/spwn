package skeleton

import (
	"fmt"
	"slices"
	"strings"
)

var ruleL02 = Rule{ID: "L-02", Name: "a word of the command line has one owner", Protects: "nothing an extension or a brick is named can take a word the program says already: a noun of the core, a word that stands alone, the hidden noun, a word the command line gave up; an extension gives calls under its own name alone", Check: Tree.shadowed}

// invariant: a word of the command line has one owner. An extension is never named as a word the program says
// already, alone or as a noun, nor as the hidden noun, and gives calls under its own name alone; a brick is never
// named as a noun whose calls another gives, nor as a word that stands alone and is not its own.
func (t Tree) shadowed() []string {
	var v []string
	alone := map[string]bool{}
	nouns := map[string]string{}
	for _, command := range t.commandLine().Commands {
		noun, _, two := strings.Cut(command.Name, " ")
		switch {
		case !two:
			alone[noun] = true
		case command.Group != hiddenGroup && nouns[noun] == "":
			nouns[noun] = command.Name
		}
	}
	givers := map[string][]string{}
	for call, brickPath := range t.declaredCalls() {
		noun, _, _ := strings.Cut(call, ".")
		if !slices.Contains(givers[noun], brickPath) {
			givers[noun] = append(givers[noun], brickPath)
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		name := brick.Name
		if m := brick.Extension; m != nil {
			file := brickPath + "/extension.yaml"
			switch {
			case slices.Contains(retiredCommands, name):
				v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line no longer says", file, name))
			case name == hiddenGroup:
				v = append(v, fmt.Sprintf("%s: is named `%s`, the hidden noun of the command line", file, name))
			case alone[name]:
				v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line says already: `spwn %s`", file, name, name))
			case nouns[name] != "":
				v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line says already: `spwn %s`", file, name, nouns[name]))
			}
			given := slices.Clone(m.Calls)
			for _, c := range m.Commands {
				given = append(given, c.Call)
			}
			slices.Sort(given)
			for _, call := range slices.Compact(given) {
				if !strings.HasPrefix(call, name+".") {
					v = append(v, fmt.Sprintf("%s: gives the call %s: an extension adds a command under its own noun, `%s`, and no other", file, call, name))
				}
			}
			continue
		}
		if brick.Zone == kernel || t.Zones[brick.Zone].Program {
			continue
		}
		file := brickPath + "/" + brick.Declaration()
		gives := slices.Contains(givers[name], brickPath)
		slices.Sort(givers[name])
		switch {
		case slices.Contains(retiredCommands, name):
			v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line no longer says", file, name))
		case name == hiddenGroup:
			v = append(v, fmt.Sprintf("%s: is named `%s`, the hidden noun of the command line", file, name))
		case len(givers[name]) > 0 && !gives:
			v = append(v, fmt.Sprintf("%s: is named `%s`, the noun of calls %s gives, and gives none of them", file, name, strings.Join(givers[name], ", ")))
		case alone[name] && !gives:
			v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line says already: `spwn %s`", file, name, name))
		}
	}
	return v
}
