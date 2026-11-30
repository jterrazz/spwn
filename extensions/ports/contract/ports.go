package contract

import (
	"spwn.sh/core/extension"
)

// value: who may reach a port of a machine, from the narrowest: the machine itself, the private network its owner's
// machines share, or anyone on the internet.
const (
	Local   = "local"
	Private = "private"
	Public  = "public"
)

// value: the audiences, from the narrowest, as `--to` takes them.
var Audiences = []string{Local, Private, Public}

// value: the audience of a share that names none, the private network, as the words of `ports share` say.
const Unnamed = Private

// value: what exposes a port a machine declares public, from outside Spwn, as `--via` takes it.
var Routes = []string{"cloudflare-tunnel", "tailscale-funnel", "lan"}

// value: the ports of a machine: whether its private shares are served over https or plain http; the shares, each with its audience and its link; the ports declared public by
// something outside Spwn; each entry of the private network the network did not take back yet, which Spwn asks it to
// remove again at every beat; and every other port a program listens on, by who reaches it, which `ports.list` alone
// reads and every other call answers empty.
type Ports struct {
	Machine   string      `json:"machine"`
	HTTPS     bool        `json:"https"`
	Shares    []Shared    `json:"shares"`
	Declared  []Declared  `json:"declared"`
	Owed      []Owed      `json:"owed"`
	Listening []Listening `json:"listening"`
}

// value: who reaches a port a program listens on that Spwn neither shares nor was told of, from the widest: anything
// the machine's network reaches, which needs its owner to say whether it should; the private network alone; or the
// machine alone.
const NeedsYou = "needs-you"

// value: one port a program of the machine listens on that is neither shared nor declared: who reaches it, the widest
// of its addresses, and each address it listens at, `*` for every interface.
type Listening struct {
	Port  int      `json:"port"`
	Reach string   `json:"reach"`
	On    []string `json:"on"`
}

// value: one port shared: who reaches it, and the link they reach it at.
type Shared struct {
	Port int    `json:"port"`
	To   string `json:"to"`
	Link string `json:"link"`
}

// value: one port declared public, what exposes it, and where it is reached, none when only its route is known.
type Declared struct {
	Port int    `json:"port"`
	Via  string `json:"via"`
	URL  string `json:"url,omitempty"`
}

// value: an entry of the private network that serves a port Spwn stopped sharing, until the network takes it back.
type Owed struct {
	Port   int    `json:"port"`
	Served int    `json:"served"`
	To     string `json:"to"`
}

type ListInput struct {
	All string `json:"all" call:"switch" help:"also list the ports that listen on their machine only"`
}

type ShareInput struct {
	Port string `json:"port" call:"argument" help:"a port number"`
	To   string `json:"to" call:"flag" help:"who may reach it: local, private or public; private when not said"`
}

type PortInput struct {
	Port string `json:"port" call:"argument" help:"a port number"`
}

type DeclareInput struct {
	Port string `json:"port" call:"argument" help:"a port number"`
	Via  string `json:"via" call:"flag" help:"what exposes it: cloudflare-tunnel, tailscale-funnel or lan"`
	URL  string `json:"url" call:"flag" help:"where it is reached"`
}

var List = extension.Declaration[ListInput, Ports]{
	Name:    "ports.list",
	Summary: "List every listening port by who can reach it: needs you, public, private, this machine only.",
	Example: "ports list --on build",
	Errors:  []extension.Mode{Unreadable},
}

var Share = extension.Declaration[ShareInput, Ports]{
	Name:    "ports.share",
	Summary: "Reserve a machine's port and share it, with the private network unless another audience is named; the link is printed before anything listens.",
	Example: "ports share 3000 --on build --to private --confirm 3000",
	Errors:  []extension.Mode{NotAPort, Reserved, UnknownAudience, NoTailscale, SignedOut, Taken, NoFunnelPort, StillShared, Refused, Unreadable, Released},
	Names:   "port",
	Confirm: func(in ShareInput) extension.Action {
		to := in.To
		if to == "" {
			to = Unnamed
		}
		return extension.Action{Consequence: "port " + in.Port + " of the machine, reached by " + Reach[to] + " once shared"}
	},
}

// value: who an audience lets reach a port, in the words a person reads before saying yes.
var Reach = map[string]string{
	Local:   "the machine itself alone",
	Private: "every machine of the private network",
	Public:  "anyone on the internet",
}

type HTTPSInput struct {
	State string `json:"state" call:"argument" help:"on or off"`
}

// value: the words `ports https` takes: https with a certificate, or plain http.
var Schemes = []string{"on", "off"}

var HTTPS = extension.Declaration[HTTPSInput, Ports]{
	Name:    "ports.https",
	Summary: "Make a machine's private links https:// with a certificate, or plain http://; a public link stays https://, the one scheme Funnel takes.",
	Example: "ports https off --on mini",
	Errors:  []extension.Mode{UnknownScheme, NoTailscale, StillShared, Refused, Unreadable, Released},
}

var Unshare = extension.Declaration[PortInput, Ports]{
	Name:    "ports.unshare",
	Summary: "Stop sharing a port, and do not share it again until asked.",
	Example: "ports unshare 3000 --on build",
	Errors:  []extension.Mode{NotAPort, NotShared, StillShared, Unreadable, Released},
}

var Declare = extension.Declaration[DeclareInput, Ports]{
	Name:    "ports.declare",
	Summary: "Say that a port is made public by something outside Spwn, so it is listed as such.",
	Example: "ports declare 8080 --on mini --via lan",
	Errors:  []extension.Mode{NotAPort, UnknownRoute, Unreadable},
}

var Undeclare = extension.Declaration[PortInput, Ports]{
	Name:    "ports.undeclare",
	Summary: "Take a declaration back.",
	Example: "ports undeclare 8080 --on mini",
	Errors:  []extension.Mode{NotAPort, NotDeclared, Unreadable},
}

var (
	NotAPort = extension.Mode{
		Code:   "ports.not-a-port",
		Type:   extension.Refused,
		When:   "the port is not a number from 1 to 65535",
		Repair: "name the port by its number, such as 3000",
	}
	Reserved = extension.Mode{
		Code:   "ports.reserved",
		Type:   extension.Refused,
		When:   "the port is the machine's ssh, 22, or a port of the system, below 1024, which Spwn never shares",
		Repair: "serve the program on a port from 1024 up, then share that one",
	}
	UnknownAudience = extension.Mode{
		Code:   "ports.unknown-audience",
		Type:   extension.Refused,
		When:   "the audience is none of local, private and public",
		Repair: "name one of local, private or public after --to",
	}
	UnknownScheme = extension.Mode{
		Code:   "ports.unknown-scheme",
		Type:   extension.Refused,
		When:   "the word is neither on nor off",
		Repair: "say on for https:// links, or off for plain http://",
	}
	UnknownRoute = extension.Mode{
		Code:   "ports.unknown-route",
		Type:   extension.Refused,
		When:   "the route is none of cloudflare-tunnel, tailscale-funnel and lan",
		Repair: "name one of cloudflare-tunnel, tailscale-funnel or lan after --via",
	}
	NoTailscale = extension.Mode{
		Code:   "ports.no-tailscale",
		Type:   extension.Refused,
		When:   "sharing beyond the machine goes through Tailscale, which the machine does not have",
		Repair: "add the plugin tailscale to the machine, sign it in, then share the port again",
	}
	SignedOut = extension.Mode{
		Code:   "ports.signed-out",
		Type:   extension.Refused,
		When:   "Tailscale on the machine is signed in to no private network, so nothing beyond the machine can reach it",
		Repair: "sign Tailscale in on the machine, then share the port again",
	}
	Taken = extension.Mode{
		Code:   "ports.taken",
		Type:   extension.Refused,
		When:   "the private network already serves something on that port, which Spwn never takes from it, so nothing was shared",
		Repair: "read `tailscale serve status` on the machine, take that entry back if it is yours, then share the port again",
	}
	NoFunnelPort = extension.Mode{
		Code:   "ports.no-funnel-port",
		Type:   extension.Refused,
		When:   "the internet reaches a machine on three ports alone, 443, 8443 and 10000, and each serves something already",
		Repair: "unshare a public port of the machine, then share this one again",
	}
	NotShared = extension.Mode{
		Code:   "ports.not-shared",
		Type:   extension.Refused,
		When:   "Spwn does not share that port of the machine",
		Repair: "nothing to do: `ports list --on <machine>` says what is shared",
	}
	NotDeclared = extension.Mode{
		Code:   "ports.not-declared",
		Type:   extension.Refused,
		When:   "no declaration names that port of the machine",
		Repair: "nothing to do: `ports list --on <machine>` says what is declared",
	}
	StillShared = extension.Mode{
		Code:   "ports.still-shared",
		Type:   extension.Failed,
		When:   "the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes",
		Repair: "check that Tailscale runs on the machine; `ports list --on <machine>` says when the entry is gone",
	}
	Refused = extension.Mode{
		Code:   "ports.refused",
		Type:   extension.Failed,
		When:   "Tailscale refused to serve the port, in the words that follow, so nothing was shared",
		Repair: "do what Tailscale's words ask, such as making the machine's user its operator on Linux, then share the port again",
	}
	Unreadable = extension.Mode{
		Code:   "ports.unreadable",
		Type:   extension.Failed,
		When:   "what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed",
		Repair: "check that the machine is running, then run it again",
	}
	Released = extension.Mode{
		Code:   "ports.released",
		Type:   extension.Refused,
		When:   "the ports this machine shares are still run by the released Spwn",
		Repair: "share it from the released Spwn, which runs this machine's table of Tailscale until Spwn Next replaces it, or share a port of a machine Spwn Next made",
	}
)
