package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

var ruleM05 = Rule{ID: "M-05", Name: "the engine of this tree names nothing the released engine owns", Protects: "the new engine lives beside the released one and shares nothing it owns, so a bug of the new one cannot reach the old: outside an adapter `replaced` and the bridges of one table, no file names a `station` folder, a `STATION_` variable, the bundle `com.jterrazz.station`, a label under `com.jterrazz.spwn.` but `next`, `TART_HOME` (but in the hypervisor's adapter, which sets it to this engine's own folder, and in a proof that it is never inherited), a `.tart` folder, or the keychain service `\"station\"`", Check: Tree.unshared}

// value: what names a thing the released engine owns: its folders, its variables, its bundle, its keychain service
// and its hypervisor's home.
var releasedOwns = regexp.MustCompile("(?:^|[^A-Za-z0-9_.-])(station/)|(/station)\\b|(STATION_)|(com\\.jterrazz\\.station)|(TART_HOME)|(?:^|[^A-Za-z0-9_-])(\\.tart)\\b|(\"station\")")

// value: a label under the released Spwn's bundle; `next` alone is this tree's.
var releasedLabel = regexp.MustCompile(`com\.jterrazz\.spwn\.([A-Za-z0-9-]+)`)

// value: the hypervisor's home as the one adapter of the hypervisor sets it, to its own folder, over the one the
// process holds; and the folder of that adapter.
const (
	homeSet     = `"TART_HOME="`
	hypervisors = "/infrastructure/tart/"
)

// invariant: the adapter that reads the released engine's machines, a folder `replaced`, and the bridges are where
// the new tree is allowed to name what the released engine owns. Two namings of the hypervisor's home are no share:
// the adapter of the hypervisor setting it, as the literal `"TART_HOME="`, to the folder of this engine's machines,
// and a proof, a file under a folder `specs` or a test, that hands it to show it is never inherited. Any other
// naming of it, and every other thing the released engine owns, still refuses the tree.
func (t Tree) unshared() []string {
	var v []string
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		segments := strings.Split(file, "/")
		if bridgeOf(file) != "" || slices.Contains(segments, "replaced") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		read := string(raw)
		switch {
		case slices.Contains(segments, "specs") || strings.HasSuffix(file, "_test.go"):
			read = strings.ReplaceAll(read, "TART_HOME", "")
		case strings.Contains("/"+file, hypervisors):
			read = strings.ReplaceAll(read, homeSet, "")
		}
		said := ""
		if found := releasedOwns.FindStringSubmatch(read); found != nil {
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
