package curl

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `curl -fsS -o /dev/null --max-time 5 -- <url>`, the ask of a check that is a URL, as far as a case has said
// what it answers: over HTTP to a port of the machine's own loopback a process listens on, nothing printed and exit 0
// for a status under 400, and from 400 the failure `-f` makes of it, exit 22; a host of the reserved `.invalid` domain,
// which no resolver resolves, exit 6. A port nobody listens on is said with the time the refusal took, which no case can
// say byte for byte, and any other host needs a network the state does not hold, so both are unproven. It reads
// nothing of a machine.
func Model() program.Model {
	return program.Model{
		Program: "curl",
		Claims:  []program.Claim{{Shape: "-fsS -o /dev/null --max-time 5 -- <url>", Answer: ask}},
		Serves:  map[string]program.Process{"listening": listen},
	}
}

func ask(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	parsed, err := url.Parse(words["url"])
	if err != nil {
		return program.Answer{Unproven: true}, state
	}
	host := parsed.Hostname()
	if strings.HasSuffix(host, ".invalid") {
		return program.Answer{Exit: 6, Stderr: "curl: (6) Could not resolve host: " + host + "\n"}, state
	}
	port, err := strconv.ParseUint(parsed.Port(), 10, 16)
	if parsed.Scheme != "http" || host != "127.0.0.1" || err != nil {
		return program.Answer{Unproven: true}, state
	}
	switch status := state.Listens[program.Port(port)]; {
	case status >= 200 && status < 300:
		return program.Answer{}, state
	case status >= 400 && status < 600:
		return program.Answer{Exit: 22, Stderr: fmt.Sprintf("curl: (22) The requested URL returned error: %d\n", status)}, state
	}
	return program.Answer{Unproven: true}, state
}

// value: a process that listens on the loopback port `PORT` until the case ends and answers every request over HTTP
// with the status `STATUS`, its body one byte. A port already listened on is no state a case has started from.
func listen(state program.State, env map[string]string) (program.State, bool) {
	port, err := strconv.ParseUint(env["PORT"], 10, 16)
	status, bad := strconv.Atoi(env["STATUS"])
	if _, taken := state.Listens[program.Port(port)]; err != nil || bad != nil || len(env) != 2 || port == 0 || status < 100 || status > 599 || taken {
		return state, false
	}
	if state.Listens == nil {
		state.Listens = map[program.Port]int{}
	}
	state.Listens[program.Port(port)] = status
	return state, true
}
