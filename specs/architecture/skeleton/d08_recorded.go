package skeleton

import (
	"fmt"
	"strings"
)

var ruleD08 = Rule{ID: "D-08", Name: "a kept record has one owner", Protects: "what only the owner can redo is kept in the memory of the engine under a name one brick declares, so the day the old memory is read each of its documents has one place to go: a brick of the engine or of a space keeps a record, a primitive keeps only the one of its own noun, on the shelf a program hands it, and an extension keeps a history", Check: Tree.recorded}

// invariant: a kept record has one owner. What only the owner can redo is kept in the memory of the engine under a
// name one brick declares; a brick of the engine or of a space keeps one, a primitive keeps only a record of its own
// noun, since it stands alone and is handed the shelf, and an extension keeps a history, never a record.
func (t Tree) recorded() []string {
	var v []string
	owner := map[string]string{}
	for _, brickPath := range t.extensions() {
		manifest := t.Bricks[brickPath].Extension
		for _, history := range manifest.Histories {
			owner[manifest.Name+"."+history] = brickPath + ", as a history,"
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		declaration := brickPath + "/" + brick.Declaration()
		for _, record := range brick.Publishes.Records {
			noun, _, _ := strings.Cut(record, ".")
			switch other, taken := owner[record]; {
			case !recordName.MatchString(record):
				v = append(v, fmt.Sprintf("%s: keeps the record %q, which is not named `<noun>.<store>`", declaration, record))
			case taken:
				v = append(v, fmt.Sprintf("%s: keeps the record %s, which %s keeps already: a record has one owner", declaration, record, other))
			case brick.Zone == "primitives" && noun != brick.Name:
				v = append(v, fmt.Sprintf("%s: keeps the record %s: a primitive keeps only a record of its own noun, %s", declaration, record, brick.Name))
			case brick.Zone != engineZone && brick.Zone != "primitives" && t.Zones[brick.Zone].Space == "":
				v = append(v, fmt.Sprintf("%s: keeps the record %s: a record is kept by a brick of the engine, of a space, or by a primitive of its own noun", declaration, record))
			}
			owner[record] = brickPath
		}
	}
	return v
}
