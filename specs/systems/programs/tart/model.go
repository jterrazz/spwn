package tart

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"maps"
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: where `tart` keeps its machines: the folder its own variable names, which a case points under the home, one
// folder per machine holding its configuration, its disk and its firmware store.
const (
	root   = ".tart/vms/"
	config = "config.json"
)

// value: the release whose answers the cases are, as `tart --version` prints it.
const version = "2.42.0"

// value: what `tart` adds under an error its parser raised, word for word.
const usage = "Usage: tart <subcommand>\n  See 'tart --help' for more information.\n"

// value: `tart`, as far as a case has said what it answers: machines listed, cloned, renamed and deleted, and what it
// says to a machine that is stopped or that does not exist. Every machine a ground lays is stopped, as it is on a
// real host: a running machine is one a `tart run` holds, and no case has run one yet, so a run that needs one, and a
// machine named as an image of a registry, are unproven.
func Model() program.Model {
	return program.Model{
		Program: "tart",
		Claims: []program.Claim{
			{Shape: "--version", Answer: printVersion},
			{Shape: "list --quiet", Answer: list},
			{Shape: "clone <from> <to>", Answer: clone},
			{Shape: "rename <from> <to>", Answer: rename},
			{Shape: "delete <name>", Answer: remove},
			{Shape: "run --no-graphics <name>", Answer: run},
			{Shape: "ip <name>", Answer: address("")},
			{Shape: "ip <name> --wait <seconds>", Answer: address("")},
			{Shape: "ip <name> --resolver arp", Answer: address(arp)},
			{Shape: "ip <name> --wait <seconds> --resolver arp", Answer: address(arp)},
			{Shape: "stop <name>", Answer: stop},
			{Shape: "stop --timeout <seconds> <name>", Answer: stop},
			{Shape: "exec <name> <command>", Answer: stop},
		},
		Observe: observe,
		Env:     []string{"TART_HOME=$WORKDIR/.tart"},
	}
}

var unproven = program.Answer{Unproven: true}

// value: the machines of the state by name, each the files of its folder by their name there. A folder with no
// configuration is no machine a case has laid, so the whole state is then unknown.
func machines(state program.State) (map[string]map[string]string, bool) {
	found := map[string]map[string]string{}
	for name, content := range state.Files {
		inside, ok := strings.CutPrefix(name, state.Home+"/"+root)
		if !ok {
			continue
		}
		machine, file, ok := strings.Cut(inside, "/")
		if !ok {
			return nil, false
		}
		if found[machine] == nil {
			found[machine] = map[string]string{}
		}
		found[machine][file] = content
	}
	for _, files := range found {
		if _, ok := files[config]; !ok {
			return nil, false
		}
	}
	return found, true
}

// value: a name a case has said `tart` answers for: a local machine's, never an image of a registry.
func local(names ...string) bool {
	return !slices.ContainsFunc(names, func(name string) bool { return strings.ContainsAny(name, "/:@") })
}

func missing(name string) program.Answer {
	return program.Answer{Stderr: fmt.Sprintf("the specified VM %q does not exist\n", name), Exit: 2}
}

func printVersion(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	return program.Answer{Stdout: version + "\n"}, state
}

func list(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	found, ok := machines(state)
	if !ok {
		return unproven, state
	}
	var text strings.Builder
	for _, name := range slices.Sorted(maps.Keys(found)) {
		text.WriteString(name + "\n")
	}
	return program.Answer{Stdout: text.String()}, state
}

// invariant: a clone is its source's folder under the new name, with the network address and the identifier of the
// machine drawn anew, as the real clone draws them; the fake draws them from the new name, so two runs agree and no
// two machines share an address.
func clone(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	from, to := words["from"], words["to"]
	found, ok := machines(state)
	_, source := found[from]
	_, taken := found[to]
	switch {
	case !ok || !local(from, to) || from == to || (!source && taken):
		return unproven, state
	case !source:
		return missing(from), state
	case taken:
		return program.Answer{Stderr: fmt.Sprintf("Error: VM %q already exists, use --overwrite to replace it\n", to) + usage, Exit: 64}, state
	}
	drawn, ok := redrawn(found[from][config], to)
	if !ok {
		return unproven, state
	}
	next := state.Clone()
	for file, content := range found[from] {
		next.Files[state.Home+"/"+root+to+"/"+file] = content
	}
	next.Files[state.Home+"/"+root+to+"/"+config] = drawn
	return program.Answer{}, next
}

func rename(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	from, to := words["from"], words["to"]
	found, ok := machines(state)
	_, source := found[from]
	_, taken := found[to]
	switch {
	case !ok || !local(from, to) || from == to || (!source && taken):
		return unproven, state
	case !source:
		return program.Answer{Stderr: "Error: failed to rename a non-existent local VM: " + from + "\n" + usage, Exit: 64}, state
	case taken:
		return program.Answer{Stderr: fmt.Sprintf("Error: failed to rename VM %s, target VM %s already exists, delete it first!\n", from, to) + usage, Exit: 64}, state
	}
	next := state.Clone()
	for file, content := range found[from] {
		delete(next.Files, state.Home+"/"+root+from+"/"+file)
		next.Files[state.Home+"/"+root+to+"/"+file] = content
	}
	return program.Answer{}, next
}

func remove(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	name := words["name"]
	found, ok := machines(state)
	switch _, there := found[name]; {
	case !ok || !local(name):
		return unproven, state
	case !there:
		return missing(name), state
	}
	next := state.Clone()
	for file := range found[name] {
		delete(next.Files, state.Home+"/"+root+name+"/"+file)
	}
	return program.Answer{}, next
}

// invariant: `tart run` of a machine that is there boots it and holds it as long as it runs; no case has booted one,
// so only the refusal of a machine that is not there is answered.
func run(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	name := words["name"]
	found, ok := machines(state)
	if _, there := found[name]; !ok || there || !local(name) {
		return unproven, state
	}
	return program.Answer{Stderr: fmt.Sprintf("Error: the specified VM %q does not exist\n", name), Exit: 1}, state
}

// value: the resolver that reads the address from the host's neighbour table, which `tart` says some guests do not
// answer.
const arp = " (not all Linux distributions are compatible with the ARP resolver)"

// value: what `tart ip` answers for a machine that is not running, whichever wait it is given: no address, at once.
func address(resolver string) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		name := words["name"]
		found, ok := machines(state)
		switch _, there := found[name]; {
		case !ok || !local(name):
			return unproven, state
		case !there:
			return missing(name), state
		}
		return program.Answer{Stderr: "no IP address found, is your VM running?" + resolver + "\n", Exit: 1}, state
	}
}

// value: what `tart stop` and `tart exec` answer for a machine that is not running: the same refusal.
func stop(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	name := words["name"]
	found, ok := machines(state)
	switch _, there := found[name]; {
	case !ok || !local(name):
		return unproven, state
	case !there:
		return missing(name), state
	}
	return program.Answer{Stderr: fmt.Sprintf("VM %q is not running\n", name), Exit: 2}, state
}

// value: the frame of a machine identifier as `tart` writes it, a property list holding one UUID, and where the UUID
// sits in it.
var (
	frame = []byte("bplist00\xd1\x01\x02TUUIDO\x10\x10")
	uuid  = len(frame)
)

// value: the configuration of a clone: the source's, line for line, with its network address and its identifier drawn
// from the name of the clone, a locally administered address and a UUID of version 4. A configuration without either
// line is none a case laid.
func redrawn(source, name string) (string, bool) {
	sum := sha256.Sum256([]byte(name))
	mac := sum[:6]
	mac[0] = mac[0]&0xfe | 0x02
	id := slices.Clone(sum[6:22])
	id[6] = id[6]&0x0f | 0x40
	id[8] = id[8]&0x3f | 0x80
	lines := strings.Split(source, "\n")
	drawn := 0
	for i, line := range lines {
		key, value, ok := strings.Cut(line, " : ")
		switch strings.TrimSpace(key) {
		case `"macAddress"`:
			lines[i] = key + fmt.Sprintf(` : "%02x:%02x:%02x:%02x:%02x:%02x",`, mac[0], mac[1], mac[2], mac[3], mac[4], mac[5])
			drawn++
		case `"machineIdentifier"`:
			raw, err := base64.StdEncoding.DecodeString(strings.Trim(value, `",`))
			if !ok || err != nil || len(raw) < uuid+16 || !bytes.HasPrefix(raw, frame) {
				return "", false
			}
			copy(raw[uuid:], id)
			lines[i] = key + ` : "` + base64.StdEncoding.EncodeToString(raw) + `",`
			drawn++
		}
	}
	return strings.Join(lines, "\n"), drawn == 2
}

// value: the machines `tart` holds, by name, each with the bytes of its configuration: what a list reads, and what
// an undo is held to.
func observe(state program.State) []string {
	found, ok := machines(state)
	if !ok {
		return []string{"a folder of machines no case laid"}
	}
	var seen []string
	for _, name := range slices.Sorted(maps.Keys(found)) {
		sum := sha256.Sum256([]byte(found[name][config]))
		seen = append(seen, fmt.Sprintf("%s config sha256:%x", name, sum))
	}
	return seen
}
