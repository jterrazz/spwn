package nc

import (
	"fmt"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: OpenBSD's `nc -z -w 5 <host> <port>`, Ubuntu's, the ask of a check that is a host and a port, as far as a case
// has said what it answers: a port of the machine's own loopback a process listens on is said reached on stderr,
// exit 0, with the name the system's table of services gives the port, `*` for one of the dynamic range from 49152
// that Ubuntu's table leaves unnamed; a host of the reserved `.invalid` domain, which no resolver resolves, is said
// unresolved, exit 1. A port nobody listens on exits 1 and prints nothing, which the case grammar cannot say, a port the
// table names is said by a name the state does not hold, and any other host needs a network it does not hold either:
// all three are unproven. It reads nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "nc",
		Claims:  []program.Claim{{Shape: "-z -w 5 <host> <port>", Answer: ask}},
		Serves:  map[string]program.Process{"listening": listen},
	}
}

// value: the first port of the dynamic range, and the ports of it Ubuntu's `/etc/services` names.
const dynamic = 49152

var named = []uint64{57000, 60177, 60179}

func ask(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	host, port := words["host"], words["port"]
	if strings.HasSuffix(host, ".invalid") {
		return program.Answer{Exit: 1, Stderr: fmt.Sprintf("nc: getaddrinfo for host %q port %s: Name or service not known\n", host, port)}, state
	}
	number, err := strconv.ParseUint(port, 10, 16)
	if _, listened := state.Listens[program.Port(number)]; host != "127.0.0.1" || err != nil || number < dynamic || slices.Contains(named, number) || strconv.FormatUint(number, 10) != port || !listened {
		return program.Answer{Unproven: true}, state
	}
	return program.Answer{Stderr: fmt.Sprintf("Connection to %s %s port [tcp/*] succeeded!\n", host, port)}, state
}

// value: a process that listens on the loopback port `PORT` until the case ends, whatever it speaks. A port already
// listened on is no state a case has started from.
func listen(state program.State, env map[string]string) (program.State, bool) {
	port, err := strconv.ParseUint(env["PORT"], 10, 16)
	if _, taken := state.Listens[program.Port(port)]; err != nil || len(env) != 1 || port == 0 || taken {
		return state, false
	}
	if state.Listens == nil {
		state.Listens = map[program.Port]int{}
	}
	state.Listens[program.Port(port)] = 0
	return state, true
}
