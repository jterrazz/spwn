package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"
)

var ruleI10 = Rule{ID: "I-10", Name: "the skeleton imports nothing it replaces", Protects: "the new tree builds and is read with the old one deleted", Check: Tree.apart}

// value: the libraries the module may require, and the places that import each. The validator of JSON Schema,
// and what it is built on, are held by these rules alone: they judge the generated schemas with it. The calls of
// the system on a descriptor are the engine's, which holds its folder by one, and its memory's, which is opened
// in that folder. The driver of the database is imported by the adapter of the memory alone, and what the driver
// is built on by nothing of the tree. The framework of the code rules is the laws' alone: they are written for it.
// The ssh of the link is its door's alone, which proves both device keys with it.
// invariant: the folder of these rules may import each of them too.
var libraries = map[string][]string{
	"modernc.org/sqlite":               {memoryAdapter},
	"modernc.org/libc":                 {},
	"modernc.org/mathutil":             {},
	"modernc.org/memory":               {},
	"github.com/dustin/go-humanize":    {},
	"github.com/google/uuid":           {},
	"github.com/mattn/go-isatty":       {},
	"github.com/ncruces/go-strftime":   {},
	"github.com/remyoudompheng/bigfft": {},
	"go.yaml.in/yaml/v3": {
		"core/kernel/schema", "primitives/library", "core/engine/host", configurationAdapter,
		"core/machine/setting/internal/infrastructure/files", "core/machine/machinefile/internal/infrastructure/files",
		"core/agent/agent/internal/infrastructure/manifest", "core/agent/team/internal/infrastructure/manifest",
		"core/agent/skill/internal/infrastructure/manifest", "core/agent/sandbox/internal/infrastructure/manifest",
		"core/os/project/internal/infrastructure/files", "core/os/workflow/internal/infrastructure/manifest",
		"app/cli/infrastructure/outbound/terminal", "app/specs",
	},
	"github.com/santhosh-tekuri/jsonschema/v6":            {},
	"golang.org/x/text":                                   {},
	"golang.org/x/sys":                                    {},
	"golang.org/x/sys/unix":                               {"app/engine/engine.go", "core/engine/system/internal/infrastructure/local", memoryAdapter},
	"github.com/golangci/plugin-module-register":          {},
	"github.com/golangci/plugin-module-register/register": {},
	"golang.org/x/tools":                                  {},
	"golang.org/x/tools/go/analysis":                      {},
	"golang.org/x/crypto":                                 {},
	"golang.org/x/crypto/ssh":                             {sshAdapter, linkProofs},
	"golang.org/x/crypto/ssh/agent":                       {sshAdapter, linkProofs},
}

// value: the proofs of the link, which speak ssh and an ssh agent to the link's door as a client of each.
const linkProofs = linkDoor + "/specs"

// value: the one folder that speaks ssh: the link's door and its dial.
const sshAdapter = linkDoor + "/internal/infrastructure/door"

// value: the one folder that imports the driver of the database.
const memoryAdapter = "core/engine/memory/internal/infrastructure/sqlite"

func (t Tree) apart() []string {
	var v []string
	for _, file := range t.goFiles() {
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			first, _, _ := strings.Cut(imported, "/")
			_, listed := libraries[imported]
			allowed := listed && strings.HasPrefix(file, t.Product.Laws+"/") ||
				slices.ContainsFunc(libraries[imported], func(place string) bool { return file == place || strings.HasPrefix(file, place+"/") })
			switch {
			case strings.HasPrefix(imported, "unreadable: "):
				v = append(v, file+": "+imported)
			case isLocal && t.zoneOf(inside) == "" && inside != path.Dir(coreFile) && !(t.proof(file) && strings.HasPrefix(inside, marker+"/")):
				v = append(v, fmt.Sprintf("%s: imports %s, which is not the skeleton", file, imported))
			case !isLocal && strings.Contains(first, ".") && !allowed:
				v = append(v, fmt.Sprintf("%s: imports %s, a library the skeleton does not list for it", file, imported))
			}
		}
	}
	module, _ := fs.ReadFile(t.FS, "go.mod")
	for _, line := range strings.Split(string(module), "\n") {
		for i, word := range strings.Fields(line) {
			_, listed := libraries[word]
			if i == 0 && word == "replace" || strings.Contains(word, "/") && !strings.HasPrefix(word, "//") && !listed {
				v = append(v, "go.mod: "+strings.TrimSpace(line)+": the module requires the listed libraries alone, and replaces none")
				break
			}
		}
	}
	return v
}
