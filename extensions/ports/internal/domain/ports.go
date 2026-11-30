package domain

import (
	"encoding/json"
	"errors"
	"maps"
	"net/netip"
	"slices"
	"strconv"
	"strings"
)

// value: what Spwn keeps of the ports of one machine, as one document: whether its private shares are served over
// plain http, the shares, the ports declared public from outside, and the entries of the private network it stopped
// sharing that the network did not take back yet.
type Table struct {
	Plain    bool       `json:"plain,omitempty"`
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

// value: one entry of the private network: the port it is served on there, whether the internet reaches it too,
// whether it is served over plain http rather than https, and the target it proxies to, which is the port of the
// machine it serves; and that port.
type Entry struct {
	Port   int    `json:"port"`
	Served int    `json:"served"`
	Funnel bool   `json:"funnel"`
	Plain  bool   `json:"plain,omitempty"`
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
	TCP map[string]struct {
		HTTP bool `json:"HTTP"`
	} `json:"TCP"`
	Web map[string]struct {
		Handlers map[string]struct {
			Proxy string `json:"Proxy"`
		} `json:"Handlers"`
	} `json:"Web"`
	AllowFunnel map[string]bool `json:"AllowFunnel"`
}

// invariant: each handler at the root of a listener is one entry, served on the listener's port, reached by the
// internet when Funnel is allowed on that listener, and over plain http when its port says HTTP; a handler on a path
// below the root is an entry too, which holds its port, and no share of Spwn serves one. What is no JSON object is an
// error, never an empty network.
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
			net.Entries = append(net.Entries, Entry{Served: port, Funnel: said.AllowFunnel[at], Plain: said.TCP[word].HTTP, Target: target})
		}
	}
	return net, nil
}

// invariant: an entry is the one Spwn set only when it is served on the same port, to the same audience, by the same
// scheme, and proxies to the same target: an entry that differs in any is someone else's, and Spwn never takes it back.
func (t Tailnet) Has(entry Entry) bool {
	return slices.ContainsFunc(t.Entries, func(on Entry) bool {
		return on.Served == entry.Served && on.Funnel == entry.Funnel && on.Plain == entry.Plain && on.Target == entry.Target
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

// value: one port a program of the machine listens on, and each address it listens at, `*` for every interface.
type Listener struct {
	Port int
	On   []string
}

// value: who reaches an address a port listens at, from the narrowest: the machine alone, its private network, or
// anything its network reaches.
type Reach int

const (
	OnMachine Reach = iota
	OnTailnet
	OnNetwork
)

// value: the addresses Tailscale gives a node on its tailnet.
var tailnet = []netip.Prefix{netip.MustParsePrefix("100.64.0.0/10"), netip.MustParsePrefix("fd7a:115c:a1e0::/48")}

// invariant: a loopback reaches the machine alone, an address of the tailnet its private network, and every other
// address, every interface and the network around the machine, anything that network reaches; a word that is no
// address reaches as widely as any.
func ReachOf(address string) Reach {
	ip, err := netip.ParseAddr(address)
	switch {
	case err != nil:
		return OnNetwork
	case ip.IsLoopback():
		return OnMachine
	case slices.ContainsFunc(tailnet, func(p netip.Prefix) bool { return p.Contains(ip) }):
		return OnTailnet
	}
	return OnNetwork
}

// value: who reaches the port, the widest of its addresses.
func (l Listener) Reach() Reach {
	widest := OnMachine
	for _, address := range l.On {
		widest = max(widest, ReachOf(address))
	}
	return widest
}

// value: what a machine prints of its listeners, by the program that lists them on its kernel: `ss -Hltn` on Linux,
// `lsof -nP -iTCP -sTCP:LISTEN -Fn` on a Mac.
var Lists = map[string][]string{
	"Linux":  {"ss", "-Hltn"},
	"Darwin": {"lsof", "-nP", "-iTCP", "-sTCP:LISTEN", "-Fn"},
}

// invariant: each listener is the address and port of a line: the fourth column of `ss`, or a line of `lsof` that
// opens with `n`. An address in brackets loses them, one with a zone loses its zone, and every interface, `0.0.0.0`,
// `::` or `*`, is written `*`. The ports come in their order, each address once; a line that names no port is an error,
// never a port that does not listen.
func Listeners(kernel, output string) ([]Listener, error) {
	at := map[int][]string{}
	for line := range strings.Lines(output) {
		line = strings.TrimSpace(line)
		var local string
		switch kernel {
		case "Linux":
			fields := strings.Fields(line)
			if len(fields) == 0 {
				continue
			}
			if len(fields) < 4 {
				return nil, errors.New("a line of `ss` names no address: " + line)
			}
			local = fields[3]
		case "Darwin":
			named, found := strings.CutPrefix(line, "n")
			if !found {
				continue
			}
			local = named
		default:
			return nil, errors.New("no program lists the listeners of a kernel " + kernel)
		}
		split := strings.LastIndex(local, ":")
		if split < 0 {
			return nil, errors.New("a listener names no port: " + local)
		}
		port, err := Port(local[split+1:])
		if err != nil {
			return nil, errors.New("a listener names no port: " + local)
		}
		address, _, _ := strings.Cut(strings.Trim(local[:split], "[]"), "%")
		if address == "0.0.0.0" || address == "::" {
			address = "*"
		}
		if !slices.Contains(at[port], address) {
			at[port] = append(at[port], address)
		}
	}
	listeners := []Listener{}
	for _, port := range slices.Sorted(maps.Keys(at)) {
		on := at[port]
		slices.Sort(on)
		listeners = append(listeners, Listener{Port: port, On: on})
	}
	return listeners, nil
}

// value: why a program a machine ran for the ports was cut off: it did not answer within its bound.
func Unanswered(command []string, bound string) error {
	return errors.New("`" + strings.Join(command, " ") + "` did not answer within " + bound)
}

// value: the line a person reads of a link the network printed as it served: the first that opens with `https://`,
// or `http://` for an entry served plain.
func Link(printed string, plain bool) string {
	scheme := "https://"
	if plain {
		scheme = "http://"
	}
	for line := range strings.Lines(printed) {
		if link := strings.TrimSpace(line); strings.HasPrefix(link, scheme) {
			return link
		}
	}
	return ""
}
