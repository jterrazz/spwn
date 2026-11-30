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

var ruleI16 = Rule{ID: "I-16", Name: "one door per real system", Protects: "a program is run and a file is read and written behind `core/engine/system`, the network is opened by `core/engine/link` and the face that listens, the database by `core/engine/memory`, and the system itself is called by those doors alone: the adapters still outside are a short list that only shrinks", Check: Tree.doors}

const systemDoor = "core/engine/system"

const linkDoor = "core/engine/link"

const memoryDoor = "core/engine/memory"

// value: the adapters that still reach a real system outside its one door, each to come behind it, by its folder or
// by its one file; a line leaves when its adapter does.
var stillOutside = map[string]string{
	"app/cli/infrastructure/outbound/desktop":           "os/exec",
	"app/engine/engine.go":                              "write",
	"core/machine/machine/internal/infrastructure/tart": "os/exec",
}

// value: the adapters that still read a file outside the door, by their folder or by their one file, each with why it
// is not behind the door yet; a line leaves when its adapter comes behind it.
var readsOutside = map[string]string{
	"app/engine/engine.go": "the engine face looks at the folder of the program's state, outside every project, before it makes it, and follows the links to the file it runs to find the app it is installed in",
	"extensions/storage/internal/infrastructure/local/folder.go": "the storage extension sizes a folder of the host its grant host-files names, which the door has no act for",
}

// value: what reads a file or a folder of the computer by its path, said in a file of Go: a read, a look, a listing,
// a walk, and a folder opened as a whole.
var reads = regexp.MustCompile(`\b(os\.(ReadFile|Open|ReadDir|Stat|Lstat|Readlink|DirFS|OpenRoot|OpenInRoot)|filepath\.(Glob|Walk|WalkDir|EvalSymlinks))\(`)

// value: the calls of the system itself, on a path or on a descriptor, said in a file of Go, and the two imports
// that make them. The door adapters make them: the door of the files and programs, and the memory, as I-10 lists them
// for `golang.org/x/sys/unix`; so does an adapter still outside listed for its writes, which it makes by them.
var (
	systemCalls   = regexp.MustCompile(`\b(unix|syscall)\.[A-Z]\w*`)
	systemImports = []string{"golang.org/x/sys/unix", "syscall"}
)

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
		calls := func() bool { return within(systemDoor) || within(memoryDoor) || open("write") }
		for _, imported := range t.imports(file) {
			switch {
			case slices.Contains(systemImports, imported) && !calls():
				v = append(v, fmt.Sprintf("%s: imports %s: the system is called behind %s and %s alone", file, imported, systemDoor, memoryDoor))
			case imported == "os/exec" && !within(systemDoor) && !open("os/exec"):
				v = append(v, fmt.Sprintf("%s: imports os/exec: a program is run behind %s alone", file, systemDoor))
			case (imported == "net" || imported == "net/http") && !within(linkDoor) && !t.listens(file):
				v = append(v, fmt.Sprintf("%s: imports %s: the network is opened under %s, by the face that listens and by the connector that asks it alone", file, imported, linkDoor))
			case imported == "database/sql" && !within(memoryDoor):
				v = append(v, fmt.Sprintf("%s: imports database/sql: the database is opened under %s alone", file, memoryDoor))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := systemCalls.Find(raw); said != nil && !calls() {
			v = append(v, fmt.Sprintf("%s: says %s: the system is called behind %s and %s alone", file, said, systemDoor, memoryDoor))
		}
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
