package tailscale

import (
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `tailscale status`, `serve status` and `funnel status`, the reads a share of a port starts from, and the six
// runs that set a share and take it back, each to the tailnet alone (`serve`), over https or plain http, or to the
// internet too (`funnel`), over https alone, as
// far as a case has said what they answer. A node signed in to no tailnet says it is logged out, exiting 1, and a
// tailnet served nothing is an empty JSON object: a real run attested both. A node signed in, which a case starts by
// `signed-in`, and what it answers once signed in, are a HYPOTHESIS of 2026-11-30 written from Tailscale's own words:
// no proof signs in to a tailnet, so no real run can attest them. What it reads of a machine is each port served, its
// target, and whether the internet reaches it.
func Model() program.Model {
	return program.Model{
		Program: "tailscale",
		Claims: []program.Claim{
			{Shape: "status", Answer: status},
			{Shape: "serve status --json", Answer: served},
			{Shape: "funnel status --json", Answer: served},
			{Shape: "serve --bg --https <port> <target>", Answer: set(false, false)},
			{Shape: "serve --bg --http <port> <target>", Answer: set(false, true)},
			{Shape: "funnel --bg --https <port> <target>", Answer: set(true, false)},
			{Shape: "serve --https <port> off", Answer: off(false, false)},
			{Shape: "serve --http <port> off", Answer: off(false, true)},
			{Shape: "funnel --https <port> off", Answer: off(true, false)},
		},
		Observe: observe,
		Serves:  map[string]program.Process{"signed-in": signIn},
	}
}

// value: the ports the tailnet lets a node funnel on, and no other.
var funnels = []program.Port{443, 8443, 10000}

// invariant: a node is signed in to the tailnet its `NAME` says, the name it is reached at there, and nothing else is
// given; a node signed in already is no state a case starts from.
func signIn(state program.State, env map[string]string) (program.State, bool) {
	name := env["NAME"]
	if len(env) != 1 || name == "" || state.Node != "" {
		return state, false
	}
	state.Node = name
	return state, true
}

func status(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if state.Node == "" {
		return program.Answer{Stdout: "Logged out.\n", Exit: 1}, state
	}
	host, _, _ := strings.Cut(state.Node, ".")
	return program.Answer{Stdout: fmt.Sprintf("100.64.0.1  %s  admin@  linux  -\n", host)}, state
}

type handler struct {
	Proxy string `json:"Proxy"`
}

type web struct {
	Handlers map[string]handler `json:"Handlers"`
}

type tcp struct {
	HTTPS bool `json:"HTTPS,omitempty"`
	HTTP  bool `json:"HTTP,omitempty"`
}

type config struct {
	TCP         map[string]tcp  `json:"TCP"`
	Web         map[string]web  `json:"Web"`
	AllowFunnel map[string]bool `json:"AllowFunnel,omitempty"`
}

// invariant: what the tailnet is served, read alike by `serve status` and `funnel status`: nothing is an empty
// object; each port served is its listener, its handler at the root, and, for one the internet reaches, its funnel.
// A tailnet served something on a node signed in to none is no state a case laid.
func served(state program.State, _ map[string]string, _ string) (program.Answer, program.State) {
	if len(state.Shares) == 0 {
		return program.Answer{Stdout: "{}\n"}, state
	}
	if state.Node == "" {
		return program.Answer{Unproven: true}, state
	}
	said := config{TCP: map[string]tcp{}, Web: map[string]web{}}
	for port, target := range state.Shares {
		at := state.Node + ":" + strconv.Itoa(int(port))
		said.TCP[strconv.Itoa(int(port))] = tcp{HTTPS: !target.Plain, HTTP: target.Plain}
		said.Web[at] = web{Handlers: map[string]handler{"/": {Proxy: target.String()}}}
		if target.Funnel {
			if said.AllowFunnel == nil {
				said.AllowFunnel = map[string]bool{}
			}
			said.AllowFunnel[at] = true
		}
	}
	printed, _ := json.MarshalIndent(said, "", "  ")
	return program.Answer{Stdout: string(printed) + "\n"}, state
}

// invariant: a node signed in serves a target of its own loopback on a port nothing serves yet, to the internet only
// on a port the tailnet funnels on, over https or, to the tailnet alone, plain http, and prints the link it is reached
// at; a port served already, a target that is not its loopback, and a node signed in to nothing are no runs a case has
// said.
func set(funnel, plain bool) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		port, held := portOf(words["port"])
		target, loopback := loopbackOf(words["target"])
		if state.Node == "" || !held || !loopback || state.Shares[port] != (program.Target{}) || funnel && !slices.Contains(funnels, port) {
			return program.Answer{Unproven: true}, state
		}
		next := state.Clone()
		if next.Shares == nil {
			next.Shares = map[program.Port]program.Target{}
		}
		next.Shares[port] = program.Target{Port: target, Funnel: funnel, Plain: plain}
		reach, verb := "within your tailnet", "Serve"
		if funnel {
			reach, verb = "on the internet", "Funnel"
		}
		scheme, standard := "https", 443
		if plain {
			scheme, standard = "http", 80
		}
		link := scheme + "://" + state.Node + "/"
		if int(port) != standard {
			link = fmt.Sprintf("%s://%s:%d/", scheme, state.Node, port)
		}
		said := fmt.Sprintf("Available %s:\n\n%s\n|-- proxy %s\n\n%s started and running in the background.\nTo disable the proxy, run: tailscale %s --%s=%d off\n",
			reach, link, program.Target{Port: target}, verb, strings.ToLower(verb), scheme, port)
		return program.Answer{Stdout: said}, next
	}
}

// invariant: a port served is taken back by the verb and the scheme it was served by, and prints nothing; a port
// served by the other verb or scheme, or not served, is no run a case has said.
func off(funnel, plain bool) func(program.State, map[string]string, string) (program.Answer, program.State) {
	return func(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
		port, held := portOf(words["port"])
		target, served := state.Shares[port]
		if state.Node == "" || !held || !served || target.Funnel != funnel || target.Plain != plain {
			return program.Answer{Unproven: true}, state
		}
		next := state.Clone()
		delete(next.Shares, port)
		return program.Answer{}, next
	}
}

func portOf(word string) (program.Port, bool) {
	port, err := strconv.ParseUint(word, 10, 16)
	return program.Port(port), err == nil && port > 0
}

func loopbackOf(word string) (program.Port, bool) {
	rest, found := strings.CutPrefix(word, "http://127.0.0.1:")
	if !found {
		return 0, false
	}
	return portOf(rest)
}

func observe(state program.State) []string {
	seen := []string{}
	for _, port := range slices.Sorted(maps.Keys(state.Shares)) {
		line := fmt.Sprintf("%d %s", port, state.Shares[port])
		if state.Shares[port].Funnel {
			line += " funnel"
		}
		if state.Shares[port].Plain {
			line += " http"
		}
		seen = append(seen, line)
	}
	return seen
}
