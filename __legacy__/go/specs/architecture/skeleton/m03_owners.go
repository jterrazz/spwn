package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"strings"
)

var ruleM03 = Rule{ID: "M-03", Name: "the migration map gives every path one owner", Protects: "what is replaced has exactly one destination, and the map cannot rot", Check: Tree.owners}

func (t Tree) owners() []string {
	var v []string
	owner := map[string]string{}
	for _, origin := range t.Origins {
		p := origin.Path
		_, err := fs.Stat(t.FS, p)
		switch other, taken := owner[p]; {
		case taken:
			v = append(v, fmt.Sprintf("%s: %s is listed twice, for %s and for %s", Migration, p, other, origin.Destination))
		case p != path.Clean(p) || !fs.ValidPath(p) || t.brickOf(p) != "" || strings.HasPrefix(p+"/", t.Product.Laws+"/"):
			v = append(v, fmt.Sprintf("%s: %s is not a path outside the skeleton, from the root", Migration, p))
		case err != nil && !strings.HasPrefix(p, "@"):
			v = append(v, fmt.Sprintf("%s: %s does not exist", Migration, p))
		case origin.Destination == Deleted && origin.Because == "":
			v = append(v, fmt.Sprintf("%s: %s is deleted, and the row does not say why", Migration, p))
		case origin.Destination != Deleted && t.Kind(origin.Destination) == "":
			v = append(v, fmt.Sprintf("%s: %s goes to %s, which is no brick, no zone, no face, no unit of the skeleton, and not `%s`", Migration, p, origin.Destination, Deleted))
		}
		owner[p] = origin.Destination
	}
	return v
}
