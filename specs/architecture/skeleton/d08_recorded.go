package skeleton

import (
	"fmt"
)

var ruleD08 = Rule{ID: "D-08", Name: "a kept record has one owner", Protects: "what only the owner can redo is kept in the memory of the engine under a name one brick declares, so the day the old memory is read each of its documents has one place to go: a brick of the engine or of a space keeps a record, a primitive keeps none, and an extension keeps a history", Check: Tree.recorded}

// invariant: a kept record has one owner. What only the owner can redo is kept in the memory of the engine under a
// name one brick declares; a brick of the engine or of a space keeps one, a primitive stands alone and keeps none,
// and an extension keeps a history, never a record.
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
			switch other, taken := owner[record]; {
			case !recordName.MatchString(record):
				v = append(v, fmt.Sprintf("%s: keeps the record %q, which is not named `<noun>.<store>`", declaration, record))
			case taken:
				v = append(v, fmt.Sprintf("%s: keeps the record %s, which %s keeps already: a record has one owner", declaration, record, other))
			case brick.Zone != engineZone && t.Zones[brick.Zone].Space == "":
				v = append(v, fmt.Sprintf("%s: keeps the record %s: a record is kept by a brick of the engine or of a space, and by nothing that stands alone", declaration, record))
			}
			owner[record] = brickPath
		}
	}
	return v
}
