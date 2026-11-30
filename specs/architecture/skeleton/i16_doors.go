package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleI16 = Rule{ID: "I-16", Name: "one door per real system", Protects: "a program is run and a file is read and written behind `core/engine/system`, the network is opened by `core/engine/link` and the face that listens, the database by `core/engine/memory`: the adapters still outside are a short list that only shrinks", Check: Tree.doors}

const systemDoor = "core/engine/system"

const linkDoor = "core/engine/link"

const memoryDoor = "core/engine/memory"

// value: the adapters that still reach a real system outside its one door, each to come behind it, by its folder or
// by its one file; a line leaves when its adapter does.
var stillOutside = map[string]string{
	"app/cli/infrastructure/outbound/desktop":            "os/exec",
	"app/engine/engine.go":                               "write",
	"core/machine/machine/internal/infrastructure/tart":  "os/exec",
	"core/machine/setting/internal/infrastructure/files": "write",
	"core/engine/engine/internal/infrastructure/files":   "write",
}

// value: the adapters that still read a file outside the door, by their folder or by their one file, each with why it
// is not behind the door yet; a line leaves when its adapter comes behind it.
var readsOutside = map[string]string{
	"core/engine/engine/internal/infrastructure/process/configuration.go": "the file of the configuration says how the program runs, the door included, so it is read before any door is composed",
	"core/engine/engine/internal/infrastructure/files":                    "the histories are read where they are written, by an adapter listed for its writes, and come behind the door with them",
	"core/machine/setting/internal/infrastructure/files":                  "the applied settings are read where they are written, by an adapter listed for its writes, and come behind the door with them",
	"core/machine/machinefile/internal/infrastructure/files":              "a Machinefile is named by the person who runs the command, as a path of their own; it comes behind the door with the brick that holds a project to its folder",
}

// value: what reads a file of the computer, said in a file of Go.
var reads = regexp.MustCompile(`\bos\.(ReadFile|Open|ReadDir)\(`)

// invariant: product code reaches a real system through one door each. A proof is no product code.
func (t Tree) doors() []string {
	var v []string
	used, read := map[string]bool{}, map[string]bool{}
	for _, file := range t.zoneFiles(isGo) {
		if _, zoned := t.Zones[t.zoneOf(file)]; !zoned || t.proof(file) {
			continue
		}
		dir := path.Dir(file)
		within := func(door string) bool { return strings.HasPrefix(dir+"/", door+"/") }
		open := func(reach string) bool {
			for _, place := range []string{file, dir} {
				if stillOutside[place] == reach {
					used[place] = true
					return true
				}
			}
			return false
		}
		for _, imported := range t.imports(file) {
			switch {
			case imported == "os/exec" && !within(systemDoor) && !open("os/exec"):
				v = append(v, fmt.Sprintf("%s: imports os/exec: a program is run behind %s alone", file, systemDoor))
			case (imported == "net" || imported == "net/http") && !within(linkDoor) && !t.listens(file):
				v = append(v, fmt.Sprintf("%s: imports %s: the network is opened under %s, by the face that listens and by the connector that asks it alone", file, imported, linkDoor))
			case imported == "database/sql" && !within(memoryDoor):
				v = append(v, fmt.Sprintf("%s: imports database/sql: the database is opened under %s alone", file, memoryDoor))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := writes.Find(raw); said != nil && !within(systemDoor) && !open("write") {
			v = append(v, fmt.Sprintf("%s: says %s a file is written behind %s alone", file, strings.TrimSuffix(string(said), "(")+":", systemDoor))
		}
		if said := reads.Find(raw); said != nil && !within(systemDoor) {
			reading := false
			for _, place := range []string{file, dir} {
				if _, listed := readsOutside[place]; listed {
					read[place], reading = true, true
				}
			}
			if !reading {
				v = append(v, fmt.Sprintf("%s: says %s a file is read behind %s alone", file, strings.TrimSuffix(string(said), "(")+":", systemDoor))
			}
		}
	}
	for _, dir := range slices.Sorted(maps.Keys(stillOutside)) {
		if _, err := fs.Stat(t.FS, dir); err == nil && !used[dir] {
			v = append(v, fmt.Sprintf("%s: listed as still outside its door, and reaches no real system: its line leaves the list", dir))
		}
	}
	for _, place := range slices.Sorted(maps.Keys(readsOutside)) {
		if _, err := fs.Stat(t.FS, place); err == nil && !read[place] {
			v = append(v, fmt.Sprintf("%s: listed as still reading outside its door, and reads no file: its line leaves the list", place))
		}
	}
	return v
}

// value: whether a file is of the face of a program that listens, its engine, or of the one connector of the command
// line that asks it through its socket.
func (t Tree) listens(file string) bool {
	zone := t.zoneOf(file)
	return t.Zones[zone].Program && (strings.HasPrefix(file, zone+"/engine/") || strings.HasPrefix(file, path.Join(zone, cliFace, connector)+"/"))
}
