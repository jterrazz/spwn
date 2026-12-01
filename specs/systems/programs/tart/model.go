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
	Home   = ".tart"
	root   = Home + "/vms/"
	config = "config.json"
)

// value: where a guest of that name is laid under the home, by the file that makes it a machine of `tart`: the folder
// a case's TART_HOME names stands for any folder a TART_HOME names.
func Laid(name string) string {
	return root + name + "/" + config
}

// value: the release whose answers the cases are, as `tart --version` prints it.
const version = "2.42.0"

// value: what `tart` adds under an error its parser raised, word for word.
const usage = "Usage: tart <subcommand>\n  See 'tart --help' for more information.\n"

// value: `tart`, as far as a case has said what it answers: machines listed, cloned, renamed and deleted, and what it
// says to a machine that is stopped, held or not there. A machine is running while a process holds the lock of its
// configuration, which is what `tart run` does; a case starts that process with `serve: [- held: { MACHINE: <name> }]`,
// so no machine is booted. A held machine has no guest behind it: it answers no address and no command. Booting a
// machine that is there, and a machine named as an image of a registry, are unproven; no real runner holds the lock
// yet (S3-11), so a held case is proved on the model and by the recorder alone.
func Model() program.Model {
	return program.Model{
		Program: "tart",
		Claims: []program.Claim{
			{Shape: "--version", Answer: printVersion},
			{Shape: "list --quiet", Answer: list},
			{Shape: "list --format json", Answer: listed, Keyed: true},
			{Shape: "clone <from> <to>", Answer: clone},
			{Shape: "rename <from> <to>", Answer: rename},
			{Shape: "delete <name>", Answer: remove},
			{Shape: "set <name> --random-mac", Answer: readdress},
			{Shape: "run --no-graphics <name>", Answer: run},
			{Shape: "run --no-graphics --net-bridged <interface> <name>", Answer: run},
			{Shape: "ip <name>", Answer: address("")},
			{Shape: "ip <name> --wait <seconds>", Answer: address("")},
			{Shape: "ip <name> --resolver arp", Answer: address(arp)},
			{Shape: "ip <name> --wait <seconds> --resolver arp", Answer: address(arp)},
			{Shape: "stop <name>", Answer: stop(false)},
			{Shape: "stop --timeout <seconds> <name>", Answer: stop(true)},
			{Shape: "exec <name> <command>", Answer: execute},
		},
		Observe: observe,
		Env:     []string{"TART_HOME=$WORKDIR/.tart"},
		Serves:  map[string]program.Process{"held": hold},
	}
}

// value: the lock `tart run` holds while its machine runs: the one of its configuration.
func lock(state program.State, name string) string {
	return state.Home + "/" + root + name + "/" + config
}

func held(state program.State, name string) bool {
	return slices.Contains(state.Held, lock(state, name))
}

// value: a process that holds the lock of a machine's configuration until the case ends, as `tart run` does while
// its machine runs: the machine named by `MACHINE` is then running. A machine that is not there, or already held, is
// no state a case has started from.
func hold(state program.State, env map[string]string) (program.State, bool) {
	name := env["MACHINE"]
	found, ok := machines(state)
	if _, there := found[name]; !ok || !there || len(env) != 1 || held(state, name) {
		return state, false
	}
	state.Held = append(state.Held, lock(state, name))
	return state, true
}

func running(name string) program.Answer {
	return program.Answer{Stderr: fmt.Sprintf("VM %q is running\n", name), Exit: 1}
}

// value: the moment the fake says a machine was last read: one the real disk could hold, since the fake reads no clock.
const accessed = "2026-01-01T00:00:00Z"

// invariant: `tart list --format json` writes each machine as an object of seven members, in the order of the names,
// the members in an order it draws each run, which the claim's Keyed reads away. A disk and a size of zero are what
// it says of the empty disk and firmware a ground lays; a machine whose files hold more is no ground a case laid.
func listed(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	found, ok := machines(state)
	if !ok {
		return unproven, state
	}
	objects := []string{}
	for _, name := range slices.Sorted(maps.Keys(found)) {
		if found[name]["disk.img"] != "" || found[name]["nvram.bin"] != "" {
			return unproven, state
		}
		on, said := held(state, name), "stopped"
		if on {
			said = "running"
		}
		objects = append(objects, fmt.Sprintf("  {\n    \"Accessed\" : %q,\n    \"Disk\" : 0,\n    \"Name\" : %q,\n    \"Running\" : %t,\n    \"Size\" : 0,\n    \"Source\" : \"local\",\n    \"State\" : %q\n  }", accessed, name, on, said))
	}
	if len(objects) == 0 {
		return program.Answer{Stdout: "[\n\n]\n"}, state
	}
	return program.Answer{Stdout: "[\n" + strings.Join(objects, ",\n") + "\n]\n"}, state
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
	case held(state, from) && taken:
		return unproven, state
	case held(state, from):
		return running(from), state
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
	case held(state, name):
		return running(name), state
	}
	next := state.Clone()
	for file := range found[name] {
		delete(next.Files, state.Home+"/"+root+name+"/"+file)
	}
	return program.Answer{}, next
}

// invariant: `tart set <name> --random-mac` gives a stopped machine a network address drawn anew and prints nothing:
// tart 2.42.0 takes the name as its one argument and the flag after it (`Sources/tart/Commands/Set.swift:8-9,26-27`),
// draws `VZMACAddress.randomLocallyAdministered()` and saves the configuration (`:89-99`). The fake draws it from the
// address before, so two runs agree and it is never the one a clone drew. A machine not there, or held, is no case.
func readdress(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	name := words["name"]
	found, ok := machines(state)
	files, there := found[name]
	if !ok || !local(name) || !there || held(state, name) {
		return unproven, state
	}
	lines := strings.Split(files[config], "\n")
	drawn := false
	for i, line := range lines {
		key, value, ok := strings.Cut(line, " : ")
		if !ok || strings.TrimSpace(key) != `"macAddress"` {
			continue
		}
		sum := sha256.Sum256([]byte(value))
		sum[0] = sum[0]&0xfe | 0x02
		lines[i] = key + fmt.Sprintf(` : "%02x:%02x:%02x:%02x:%02x:%02x",`, sum[0], sum[1], sum[2], sum[3], sum[4], sum[5])
		drawn = true
	}
	if !drawn {
		return unproven, state
	}
	next := state.Clone()
	next.Files[state.Home+"/"+root+name+"/"+config] = strings.Join(lines, "\n")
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

// value: what `tart ip` answers, whichever wait it is given: no address, for a machine stopped and for one held with
// no guest behind it to lease one, each said its own way.
func address(resolver string) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		name := words["name"]
		found, ok := machines(state)
		switch _, there := found[name]; {
		case !ok || !local(name):
			return unproven, state
		case !there:
			return missing(name), state
		case held(state, name):
			return program.Answer{Stderr: "no IP address found" + resolver + "\n", Exit: 1}, state
		}
		return program.Answer{Stderr: "no IP address found, is your VM running?" + resolver + "\n", Exit: 1}, state
	}
}

func notRunning(name string) program.Answer {
	return program.Answer{Stderr: fmt.Sprintf("VM %q is not running\n", name), Exit: 2}
}

// value: what `tart stop` answers: a stopped machine is refused; a held one is stopped, its process ended and the lock
// let go, as far as a case has said, with a timeout given.
func stop(timed bool) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		name := words["name"]
		found, ok := machines(state)
		switch _, there := found[name]; {
		case !ok || !local(name) || (held(state, name) && !timed):
			return unproven, state
		case !there:
			return missing(name), state
		case !held(state, name):
			return notRunning(name), state
		}
		next := state.Clone()
		next.Held = slices.DeleteFunc(next.Held, func(path string) bool { return path == lock(state, name) })
		return program.Answer{}, next
	}
}

// value: what `tart exec` answers: a stopped machine is refused, and a held one has no guest agent to reach.
func execute(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	name := words["name"]
	found, ok := machines(state)
	switch _, there := found[name]; {
	case !ok || !local(name):
		return unproven, state
	case !there:
		return missing(name), state
	case held(state, name):
		return program.Answer{Stderr: "Failed to connect to the VM using its control socket: The operation couldn’t be completed. (GRPC.GRPCConnectionPoolError error 1.), is the Tart Guest Agent running?\n", Exit: 1}, state
	}
	return notRunning(name), state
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
		seen = append(seen, fmt.Sprintf("%s config sha256:%x running:%t", name, sum, held(state, name)))
	}
	return seen
}
