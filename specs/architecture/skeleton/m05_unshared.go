package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

var ruleM05 = Rule{ID: "M-05", Name: "the engine of this tree names nothing the released engine owns", Protects: "the new engine lives beside the released one and shares nothing it owns, so a bug of the new one cannot reach the old: outside an adapter `replaced` and the bridges of one table, no file names a `station` folder, a `STATION_` variable, the bundle `com.jterrazz.station`, a label under `com.jterrazz.spwn.` but `next`, a `.tart` folder, or the keychain service `\"station\"`; and `TART_HOME` is named by one file of product code, the one of the hypervisor brick that sets it to the engine's own folder of machines on every run of `tart`, and by the proofs that show it, and a `.tart` folder, are never inherited or touched", Check: Tree.unshared}

// value: the one file of product code that names `TART_HOME`, setting it on every run of `tart` to the engine's own
// folder of machines.
const tartHome = "core/machine/hypervisor/internal/infrastructure/tart/home.go"

// value: what names a thing the released engine owns: its folders, its variables, its bundle, its keychain service
// and its hypervisor's home.
var releasedOwns = regexp.MustCompile("(?:^|[^A-Za-z0-9_.-])(station/)|(/station)\\b|(STATION_)|(com\\.jterrazz\\.station)|(TART_HOME)|(?:^|[^A-Za-z0-9_-])(\\.tart)\\b|(\"station\")")

// value: a label under the released Spwn's bundle; `next` alone is this tree's.
var releasedLabel = regexp.MustCompile(`com\.jterrazz\.spwn\.([A-Za-z0-9-]+)`)

// invariant: the adapter that reads the released engine's machines, a folder `replaced`, and the bridges are where
// the new tree is allowed to name what the released engine owns. The hypervisor's home is no share in two places: the
// one file of the hypervisor brick that sets it to the folder of this engine's machines, and a proof, a file under a
// folder `specs` or a test, that hands it, or lays a `.tart` folder, to show neither is ever inherited or touched.
// Any other naming of them, and every other thing the released engine owns, still refuses the tree.
func (t Tree) unshared() []string {
	var v []string
	for _, file := range append(t.zoneFiles(func(string) bool { return true }), "product.yaml") {
		segments := strings.Split(file, "/")
		if bridgeOf(file) != "" || slices.Contains(segments, "replaced") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		proof := slices.Contains(segments, "specs") || strings.HasSuffix(file, "_test.go")
		said := ""
		for _, found := range releasedOwns.FindAllStringSubmatch(string(raw), -1) {
			if found[5] != "" && (file == tartHome || proof) || found[6] != "" && proof {
				continue
			}
			said = strings.Join(found[1:], "")
			break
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
