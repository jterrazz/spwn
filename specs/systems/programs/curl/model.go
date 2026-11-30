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
// for a status of 2xx, and from 400 the failure `-f` makes of it, exit 22; a host of the reserved `.invalid` domain,
// which no resolver resolves, exit 6. A port nobody listens on is said with the time the refusal took, which no case can
// say byte for byte, a process that speaks no HTTP or answers 1xx or 3xx is no case yet, and any other host needs a
// network the state does not hold: all are unproven. It reads nothing of a machine.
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
	listener, _ := state.Loopback(program.Port(port))
	switch status := listener.HTTP; {
	case status >= 200 && status < 300:
		return program.Answer{}, state
	case status >= 400 && status < 600:
		return program.Answer{Exit: 22, Stderr: fmt.Sprintf("curl: (22) The requested URL returned error: %d\n", status)}, state
	}
	return program.Answer{Unproven: true}, state
}

// invariant: a process a case starts listens until the case ends, and answers every request over HTTP with its
// `STATUS`, its body one byte: `- listening: { ADDRESS: 127.0.0.1, PORT: <port>, STATUS: <status> }`.
func listen(state program.State, env map[string]string) (program.State, bool) {
	if _, said := env["STATUS"]; !said {
		return state, false
	}
	return program.Listen(state, env)
}
