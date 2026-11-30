package domain

import (
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"
)

// value: what Spwn keeps of the ports of one machine, as one document: the shares, the ports declared public from
// outside, and the entries of the private network it stopped sharing that the network did not take back yet.
type Table struct {
	Shares   []Share    `json:"shares"`
	Declared []Declared `json:"declared"`
	Owed     []Entry    `json:"owed"`
}

// value: one port shared: its audience, its link, and the entry of the private network that serves it, none for a
// port the machine alone reaches.
type Share struct {
	Port  int    `json:"port"`
	To    string `json:"to"`
	Link  string `json:"link"`
	Entry *Entry `json:"entry,omitempty"`
}

// value: one entry of the private network: the port it is served on there, whether the internet reaches it too, and
// the target it proxies to, which is the port of the machine it serves; and that port.
type Entry struct {
	Port   int    `json:"port"`
	Served int    `json:"served"`
	Funnel bool   `json:"funnel"`
	Target string `json:"target"`
}

// value: one port declared public by something outside Spwn.
type Declared struct {
	Port int    `json:"port"`
	Via  string `json:"via"`
	URL  string `json:"url,omitempty"`
}

// value: why a word is no port Spwn shares.
var (
	ErrNotAPort = errors.New("not a port")
	ErrReserved = errors.New("reserved")
)

// value: the port of the machine's ssh, which a share never takes.
const ssh = 22

// value: the first port that is no port of the system.
const unprivileged = 1024

// invariant: a port is a number from 1 to 65535, written as digits alone.
func Port(word string) (int, error) {
	port, err := strconv.Atoi(word)
	if err != nil || port < 1 || port > 65535 || strconv.Itoa(port) != word {
		return 0, ErrNotAPort
	}
	return port, nil
}

// invariant: a share takes a port from 1024 up: never the machine's ssh, never a port of the system.
func Shareable(word string) (int, error) {
	port, err := Port(word)
	if err != nil {
		return 0, err
	}
	if port == ssh || port < unprivileged {
		return 0, ErrReserved
	}
	return port, nil
}

// value: where a port of the machine is reached on its own loopback, which is what the private network proxies to.
func Target(port int) string {
	return "http://127.0.0.1:" + strconv.Itoa(port)
}

// value: the ports the internet reaches a machine on through the private network, in the order a share takes them.
var Funnels = []int{443, 8443, 10000}

// value: what the private network serves of one machine, as `tailscale serve status --json` reads it.
type Tailnet struct {
	Entries []Entry
}

type served struct {
	Web map[string]struct {
		Handlers map[string]struct {
			Proxy string `json:"Proxy"`
		} `json:"Handlers"`
	} `json:"Web"`
	AllowFunnel map[string]bool `json:"AllowFunnel"`
}

// invariant: each handler at the root of a listener is one entry, served on the listener's port, reached by the
// internet when Funnel is allowed on that listener; a handler on a path below the root is an entry too, which holds its
// port, and no share of Spwn serves one. What is no JSON object is an error, never an empty network.
func Read(output string) (Tailnet, error) {
	var said served
	if err := json.Unmarshal([]byte(output), &said); err != nil {
		return Tailnet{}, err
	}
	var net Tailnet
	for at, listener := range said.Web {
		_, word, _ := strings.Cut(at, ":")
		port, err := Port(word)
		if err != nil {
			return Tailnet{}, errors.New("a listener on " + at + " names no port")
		}
		for path, handler := range listener.Handlers {
			target := handler.Proxy
			if path != "/" {
				target = path + " " + target
			}
			net.Entries = append(net.Entries, Entry{Served: port, Funnel: said.AllowFunnel[at], Target: target})
		}
	}
	return net, nil
}

// invariant: an entry is the one Spwn set only when it is served on the same port, to the same audience, and proxies
// to the same target: an entry that differs in any is someone else's, and Spwn never takes it back.
func (t Tailnet) Has(entry Entry) bool {
	return slices.ContainsFunc(t.Entries, func(on Entry) bool {
		return on.Served == entry.Served && on.Funnel == entry.Funnel && on.Target == entry.Target
	})
}

// invariant: a port of the private network that serves anything, Spwn's or someone else's, a stale entry included, is
// given to no share.
func (t Tailnet) Holds(port int) bool {
	return slices.ContainsFunc(t.Entries, func(on Entry) bool { return on.Served == port })
}

// invariant: a public share takes the first port the internet reaches that nothing serves, none when each serves.
func (t Tailnet) Funnel() (int, bool) {
	for _, port := range Funnels {
		if !t.Holds(port) {
			return port, true
		}
	}
	return 0, false
}

// value: the share of that port, and false when none is kept.
func (t Table) Share(port int) (Share, bool) {
	at := slices.IndexFunc(t.Shares, func(s Share) bool { return s.Port == port })
	if at < 0 {
		return Share{}, false
	}
	return t.Shares[at], true
}

// value: the table with no share of that port.
func (t Table) Without(port int) Table {
	t.Shares = slices.DeleteFunc(slices.Clone(t.Shares), func(s Share) bool { return s.Port == port })
	return t
}

// value: the table with that share, in the place of any share of its port, the shares in the order of their ports.
func (t Table) With(share Share) Table {
	t = t.Without(share.Port)
	t.Shares = append(t.Shares, share)
	slices.SortFunc(t.Shares, func(a, b Share) int { return a.Port - b.Port })
	return t
}

// value: the table owing the network the removal of that entry.
func (t Table) Owing(entry Entry) Table {
	if !slices.Contains(t.Owed, entry) {
		t.Owed = append(slices.Clone(t.Owed), entry)
	}
	return t
}

// value: the table with that declaration, in the place of any declaration of its port.
func (t Table) Declaring(declared Declared) Table {
	t = t.Undeclaring(declared.Port)
	t.Declared = append(t.Declared, declared)
	slices.SortFunc(t.Declared, func(a, b Declared) int { return a.Port - b.Port })
	return t
}

// value: the table with no declaration of that port.
func (t Table) Undeclaring(port int) Table {
	t.Declared = slices.DeleteFunc(slices.Clone(t.Declared), func(d Declared) bool { return d.Port == port })
	return t
}

// value: the line a person reads of a link the network printed as it served: the first that opens with `https://`.
func Link(printed string) string {
	for line := range strings.Lines(printed) {
		if link := strings.TrimSpace(line); strings.HasPrefix(link, "https://") {
			return link
		}
	}
	return ""
}
