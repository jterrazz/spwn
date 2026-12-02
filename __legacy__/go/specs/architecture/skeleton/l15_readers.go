package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
	"slices"
	"strings"
)

var ruleL15 = Rule{ID: "L-15", Name: "who reads a stream is read from a closed list", Protects: "the terminal adapter reads the few variables other tools and Spwn set to say who reads, each by its name, and never the whole environment", Check: Tree.readers}

var environRead = regexp.MustCompile(`\bos\.(Getenv|LookupEnv)\(([^)]*)\)`)

var environWhole = regexp.MustCompile(`\bos\.(Environ|ExpandEnv)\b`)

// value: the variables the terminal adapter reads to know who reads a stream, each set by another tool or by Spwn
// for one invocation, and no other.
var whoReads = []string{"TERM", "NO_COLOR", "CI", "CLAUDECODE", "SPWN_CLI_TERMINAL", "SPWN_CLI_SESSION"}

// invariant: the terminal adapter reads the variables that say who reads a stream, each named, and no other, and
// never the whole environment.
func (t Tree) readers() []string {
	var v []string
	for _, file := range t.codeOf(path.Join(t.face(), readerAdapter)) {
		raw, _ := fs.ReadFile(t.FS, file)
		for _, read := range environRead.FindAllStringSubmatch(string(raw), -1) {
			if name := strings.Trim(read[2], `"`); !strings.HasPrefix(read[2], `"`) || !slices.Contains(whoReads, name) {
				v = append(v, fmt.Sprintf("%s: reads %s: the terminal adapter reads %v, which say who reads, and no other variable", file, read[2], whoReads))
			}
		}
		if whole := environWhole.FindString(string(raw)); whole != "" {
			v = append(v, fmt.Sprintf("%s: says %s: the terminal adapter reads each variable it needs by name, never the whole environment", file, whole))
		}
	}
	return v
}
