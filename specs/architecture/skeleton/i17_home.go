package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"strings"
)

var ruleI17 = Rule{ID: "I-17", Name: "the home has one owner", Protects: "the home of the account the engine runs as is opened through the door of files in one place, `host.Home`, so every file of it an extension reaches goes by one grant check and one refusal of the folders another program keeps there", Check: Tree.homed}

// value: a folder of the home opened through the door of files, said in a file of Go.
var opensHome = regexp.MustCompile(`\bFolder\(\s*home\s*\)`)

// invariant: product code opens the home in one place, the file that names the bricks of the spaces counted with the
// zones; a proof opens the folder it is handed, and is no product code.
func (t Tree) homed() []string {
	var places []string
	for _, file := range append(t.zoneFiles(isGo), coreFile) {
		if _, zoned := t.Zones[t.zoneOf(file)]; (!zoned && file != coreFile) || t.proof(file) {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for range opensHome.FindAll(raw, -1) {
			places = append(places, file)
		}
	}
	if len(places) < 2 {
		return nil
	}
	return []string{fmt.Sprintf("the home is opened in %d places, %s: it is opened once, and handed as `host.Home`", len(places), strings.Join(places, ", "))}
}
