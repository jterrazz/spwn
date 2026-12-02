package skeleton

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io/fs"
	"path"
	"slices"
	"strings"

	"spwn.sh/specs/systems"
)

var ruleF05 = Rule{ID: "F-05", Name: "a case of a fake system is attested or pending", Protects: "a fake claims only what a real system answered: a case whose bytes are not hashed by a row a real run wrote on each system that has its program, in that system's own file, is a line of `specs/systems/pending.txt`, and a line a real run attested, a line with no case and a line written twice fail, so the list only shrinks", Check: Tree.attested}

const fakeSystems = marker + "/systems"

const fakeCases = fakeSystems + "/programs/*/cases/*.spec.yaml"

const fakeRows = fakeSystems + "/attested/*.yaml"

const fakePending = fakeSystems + "/pending.txt"

// invariant: a case is attested when, on each system that has the program its folder names and the kernel it needs, a
// row a real run wrote in the file of that system names its path and the hash of its bytes. A row attests its own system alone, and a case
// edited by hand is attested no more. No clock is read: what is stale is a hash.
func (t Tree) attested() []string {
	var v []string
	rows := map[string]bool{}
	written, _ := fs.Glob(t.FS, fakeRows)
	for _, file := range written {
		system := strings.TrimSuffix(path.Base(file), ".yaml")
		raw, _ := fs.ReadFile(t.FS, file)
		var said []struct {
			Case string `yaml:"case"`
			Hash string `yaml:"hash"`
		}
		if err := decodeLoose(raw, &said); err != nil {
			v = append(v, file+": unreadable: "+err.Error())
		}
		for _, row := range said {
			rows[system+" "+row.Case+" "+row.Hash] = true
		}
	}
	raw, _ := fs.ReadFile(t.FS, fakePending)
	waiting := map[string]int{}
	var lines []string
	for _, line := range strings.Split(strings.TrimSpace(string(raw)), "\n") {
		if line = strings.TrimSpace(line); line != "" {
			if waiting[line]++; waiting[line] == 1 {
				lines = append(lines, line)
			}
		}
	}
	cases, _ := fs.Glob(t.FS, fakeCases)
	var parsed map[string]systems.Case
	if sub, err := fs.Sub(t.FS, fakeSystems); err == nil {
		parsed, _ = systems.Read(sub)
	}
	for _, file := range cases {
		read, _ := fs.ReadFile(t.FS, file)
		sum := sha256.Sum256(read)
		name := strings.TrimPrefix(file, fakeSystems+"/")
		program := strings.Split(name, "/")[1]
		var missing []string
		for _, system := range systems.All() {
			if system.Runs(program, parsed[name]) && !rows[system.Name+" "+name+" sha256:"+hex.EncodeToString(sum[:])] {
				missing = append(missing, system.Name)
			}
		}
		switch attested := len(missing) == 0; {
		case attested && waiting[name] > 0:
			v = append(v, fmt.Sprintf("%s: %s: attested by a real run on each system that has %s, so its line leaves the list", fakePending, name, program))
		case !attested && waiting[name] == 0:
			v = append(v, fmt.Sprintf("%s: a case no real run attested on %s, and no line of %s lists it: a real run on each system that has %s attests it, or it waits on its line", file, strings.Join(missing, " nor on "), fakePending, program))
		}
	}
	for _, line := range lines {
		switch {
		case !slices.Contains(cases, fakeSystems+"/"+line):
			v = append(v, fmt.Sprintf("%s: %s: no case has that path, so its line leaves the list", fakePending, line))
		case waiting[line] > 1:
			v = append(v, fmt.Sprintf("%s: %s: written twice", fakePending, line))
		}
	}
	return v
}
