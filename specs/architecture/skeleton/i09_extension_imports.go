package skeleton

import (
	"fmt"
	"strings"
)

var ruleI09 = Rule{ID: "I-09", Name: "an extension imports the API, the standard library and itself", Protects: "an extension can be read, proved and deleted alone: it knows no brick of the core and no other extension; its proofs may also import the kit of extensions and the fake systems the root shares", Check: Tree.extensionImports}

// invariant: what an extension's product code may import is closed; its proofs add the kit of extensions and the fake
// systems of the root, which answer for the programs a machine runs and import nothing of the product.
func (t Tree) extensionImports() []string {
	var v []string
	for _, brickPath := range t.extensions() {
		for _, file := range t.files(brickPath, isGo) {
			for _, imported := range t.imports(file) {
				inside, isLocal := local(imported)
				first, _, _ := strings.Cut(imported, "/")
				switch {
				case !isLocal && !strings.Contains(first, "."), inside == api, inside == conformance && t.proof(file), strings.HasPrefix(inside+"/", fakeSystems+"/") && t.proof(file), strings.HasPrefix(inside+"/", brickPath+"/"):
				case t.Bricks[t.brickOf(inside)].Extension != nil:
					v = append(v, fmt.Sprintf("%s: imports %s: an extension never imports another", file, inside))
				default:
					v = append(v, fmt.Sprintf("%s: imports %s: an extension imports the API (%s), the standard library and itself", file, imported, api))
				}
			}
		}
	}
	return v
}
