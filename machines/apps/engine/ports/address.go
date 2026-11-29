package ports

import (
	"strconv"
	"strings"
)

const (
	nameLetters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-"
	pathLetters = nameLetters + "_~/"
)

func BuiltHere(link string) (string, bool) {
	// invariant: an address another Mac wrote is held, drawn and copied only
	// built again here from its parts, never as written: http or https or no
	// scheme, a name of plain letters, digits, dots and hyphens, a port that
	// is a number, and under a scheme a path of plain letters. Anything else
	// is no address: a user, a query, a fragment, a space, a control,
	// newline or bidi character, a letter outside ASCII, a bare word with
	// neither scheme nor port. What it reaches stays that Mac's choice; what
	// it is made of is not.
	scheme, rest := "", link
	for _, s := range []string{"https://", "http://"} {
		if after, ok := strings.CutPrefix(link, s); ok {
			scheme, rest = s, after
			break
		}
	}
	at, path, pathed := strings.Cut(rest, "/")
	name, port, ported := strings.Cut(at, ":")
	if name == "" || len(name) > 253 || strings.Trim(name, nameLetters) != "" || strings.HasPrefix(name, "-") || strings.HasPrefix(name, ".") {
		return "", false
	}
	out := scheme + name
	switch n, err := strconv.Atoi(port); {
	case !ported && scheme == "":
		return "", false
	case !ported:
	case err != nil || n < 1 || n > 65535 || strconv.Itoa(n) != port:
		return "", false
	default:
		out += ":" + port
	}
	switch {
	case !pathed:
	case scheme == "" || strings.Trim(path, pathLetters) != "":
		return "", false
	default:
		out += "/" + path
	}
	return out, true
}

func (m MacPorts) Reported() MacPorts {
	// invariant: the ports another Mac reported hold no address as that Mac
	// wrote it: each share's two addresses and each declared port's link are
	// built again here, and one that does not build is dropped, so no
	// surface draws, copies or opens it. Reported ports are never This
	// Mac's, whatever they say.
	m.ThisMac = false
	if m.Shared != nil {
		shared := make([]SharedPort, 0, len(m.Shared))
		for _, s := range m.Shared {
			s.URLs = URLSet{Local: rebuilt(s.URLs.Local), Public: rebuilt(s.URLs.Public)}
			shared = append(shared, s)
		}
		m.Shared = shared
	}
	if m.Ports != nil {
		heard := make([]Port, 0, len(m.Ports))
		for _, p := range m.Ports {
			if p.Declared != nil {
				declared := *p.Declared
				declared.URL = rebuilt(declared.URL)
				p.Declared = &declared
			}
			heard = append(heard, p)
		}
		m.Ports = heard
	}
	return m
}

func rebuilt(link string) string {
	built, _ := BuiltHere(link)
	return built
}

func (l Listing) Reported() Listing {
	// value: a listing another computer answered: every Mac of it reported.
	if l.AllMachines.Macs == nil {
		return l
	}
	macs := make([]MacPorts, 0, len(l.AllMachines.Macs))
	for _, m := range l.AllMachines.Macs {
		macs = append(macs, m.Reported())
	}
	l.AllMachines.Macs = macs
	return l
}
