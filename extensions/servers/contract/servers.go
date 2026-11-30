package contract

import "spwn.sh/core/extension"

// value: one machine as the extension sees it: whether it is a server, the check Spwn asks of it, whether it answers,
// and what its check answered.
type Server struct {
	Machine string `json:"machine"`
	Server  bool   `json:"server"`
	Check   string `json:"check"`
	Up      bool   `json:"up"`
	// invariant: one of `Answers`, `Silent`, `Unset`, `Unreached`.
	Health string `json:"health"`
	// value: the tries to bring it back in the ten minutes before the last beat, and whether they make a loop.
	Restarts int  `json:"restarts"`
	Looping  bool `json:"looping"`
	// value: since when its uptime is recorded, RFC 3339, and the share of the thirty days before the last beat it was
	// up, with two decimals, with how many times it went down; empty before a beat read it.
	Since        string `json:"since"`
	Availability string `json:"availability"`
	Incidents    int    `json:"incidents"`
}

// value: what the check of a server answered, one of four.
const (
	// value: the check answered healthy.
	Answers = "answers"
	// value: the check was asked and did not answer healthy within its five seconds.
	Silent = "silent"
	// value: no check is set, so the health of the server stops at whether it answers.
	Unset = "unset"
	// value: the machine does not answer, so its check was not asked.
	Unreached = "unreached"
)

// value: the servers among the machines a call answers for: the machine it is asked of when it is one, none else.
type Servers struct {
	Servers []Server `json:"servers"`
}

type NoInput struct{}

type EnableInput struct {
	Check string `json:"check" call:"flag" help:"what Spwn asks to know the server is healthy: an http or https URL, or host:port; given again, it replaces the check"`
}

var List = extension.Declaration[NoInput, Servers]{
	Name:    "servers.list",
	Summary: "List the machines marked as servers: whether each answers, and whether its health check does.",
	Example: "servers list --on mini-web",
	Far:     true,
}

var Enable = extension.Declaration[EnableInput, Server]{
	Name:    "servers.enable",
	Summary: "Mark a machine as a server: Spwn starts it with its Mac, watches its health, and asks before anything stops it.",
	Example: "servers enable --on mini-web --check https://web.example/health --confirm mini-web",
	Errors:  []extension.Mode{BadCheck, Declared},
	Far:     true,
	Confirm: func(EnableInput) extension.Action {
		return extension.Action{Consequence: "the machine becomes a server, which widens what it exposes: Spwn starts it with its Mac, watches its health, and asks before anything stops it"}
	},
}

var Disable = extension.Declaration[NoInput, Server]{
	Name:    "servers.disable",
	Summary: "Make a server an ordinary machine again: it keeps running, and nothing is deleted.",
	Example: "servers disable --on mini-web --yes",
	Errors:  []extension.Mode{NotAServer, Declared},
	Far:     true,
	Confirm: func(NoInput) extension.Action {
		return extension.Action{Consequence: "the machine stops being a server: Spwn no longer starts it with its Mac nor watches its health; it keeps running, and its check and its data are kept"}
	},
}

var (
	BadCheck = extension.Mode{
		Code:   "servers.bad-check",
		Type:   extension.Refused,
		When:   "the check is neither an http or https URL with a host, nor a host and a port from 1 to 65535, so nothing changed",
		Repair: "give `--check` a URL such as `https://web.example/health`, or a host and a port such as `web:5432`",
	}
	Declared = extension.Mode{
		Code:   "servers.declared",
		Type:   extension.Refused,
		When:   "the Machinefile the machine follows says it, whether it is a server under `extensions:` or its check as `server-check:`, and the file wins, which Spwn never rewrites, so nothing changed",
		Repair: "write `servers: on` or `servers: off` under `extensions:`, or the check as `server-check:`, in the file the machine follows, then apply it with `spwn machinefile apply`",
	}
	NotAServer = extension.Mode{
		Code:   "servers.not-a-server",
		Type:   extension.Refused,
		When:   "the machine is no server, so there is nothing to disable",
		Repair: "nothing to do: `spwn servers list` names the servers",
	}
)
