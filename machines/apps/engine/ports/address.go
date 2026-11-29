package ports

import (
	"net/netip"
	"strconv"
	"strings"
)

const (
	nameLetters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-"
	pathLetters = nameLetters + "_~/"
	pathMost    = 256
)

func BuiltHere(link string) (string, bool) {
	// invariant: an address another Mac wrote is held, drawn and copied only
	// built again here from its parts, never as written: http or https or no
	// scheme, a name of plain letters, digits, dots and hyphens, a port that
	// is a number, and under a scheme a path of plain letters. Anything else
	// is no address: a user, a query, a fragment, a space, a control,
	// newline or bidi character, a letter outside ASCII, a bare word with
	// neither scheme nor port, a path past pathMost letters, a name that
	// reaches the machine reading it. What it reaches stays that Mac's
	// choice, This Mac excepted; what it is made of is not.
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
	if aimedHere(name) || len(path) > pathMost {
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

func aimedHere(name string) bool {
	// invariant: an address another Mac wrote never names the machine that
	// reads it: `localhost` and every name under it, the loopback and the
	// unspecified addresses, and any name a browser would read as a number
	// rather than as the dotted address it is (`127.1`, `2130706433`,
	// `0x7f.0.0.1`) are refused, since each reaches This Mac's own services.
	lower := strings.ToLower(strings.TrimSuffix(name, "."))
	if lower == "localhost" || strings.HasSuffix(lower, ".localhost") {
		return true
	}
	last := lower[strings.LastIndex(lower, ".")+1:]
	if strings.Trim(last, "0123456789") != "" && !strings.HasPrefix(last, "0x") {
		return false
	}
	ip, err := netip.ParseAddr(lower)
	return err != nil || !ip.Is4() || ip.IsLoopback() || ip.IsUnspecified()
}

func rebuilt(link string) string {
	built, _ := BuiltHere(link)
	return built
}
