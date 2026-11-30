package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleC03 = Rule{ID: "C-03", Name: "the skeleton never points back", Protects: "the new tree is read as if nothing came before it: nothing outside the folder of what it replaces names that folder, the one line that sets it aside for the toolchain and the bridges of one table excepted; and no page, declaration or folder says a word the product gave up, but an adapter `replaced`, which says the name of the released program it runs", Check: Tree.silent}

const // value: the one file outside the folder of what is replaced that names it: the toolchain is told to leave it.
toolchain = "studio.config.ts"

// invariant: a migration is a noun of the product, the steps of the brick `migrations`; what points back is the
// verb, said of code that came from somewhere.
var unspoken = regexp.MustCompile(`(?i)\b(legacy|today|todays|migrat(e|es|ed|ing)|stations?|rooms|worlds)\b`)

// value: a command the command line gave up, said as a person would type it.
var retiredNoun = regexp.MustCompile(`(?i)\b(room|world)\b`)

var typedRetired = regexp.MustCompile("`spwn (help|version)\\b")

var gaveUp = []string{"room", "rooms", "world", "worlds"}

var givenUp = regexp.MustCompile(`\b(room|world)\b`)

// value: the records of the reference the desktop is measured against, and the differences decided from them: a
// record holds what the reference said, words given up since included, and a difference names each word it replaces.
var Recorded = []string{
	"app/desktop/specs/website/measure/reference",
	"app/desktop/specs/website/measure/__setup__/states.ts",
}

func recorded(p string) bool {
	return slices.ContainsFunc(Recorded, func(r string) bool { return p == r || strings.HasPrefix(p, r+"/") })
}

// invariant: the adapter `replaced` runs the released engine's program by its name, so there, and there only, that
// one name is not a word pointing back; every other word of the list still is.
func (t Tree) silent() []string {
	var v []string
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		if recorded(file) || bridgeOf(file) != "" {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		runsIt := slices.Contains(strings.Split(file, "/"), "replaced")
		for _, said := range unspoken.FindAllString(string(raw), -1) {
			if runsIt && strings.EqualFold(said, "station") {
				continue
			}
			v = append(v, fmt.Sprintf("%s: says %q, and the skeleton never points back", file, said))
			break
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
