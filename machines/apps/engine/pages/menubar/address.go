package menubar

import (
	"strconv"
	"strings"
)

const (
	nameLetters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-"
	pathLetters = nameLetters + "_~/"
)

// invariant: an address another Mac wrote reaches the clipboard only built
// again here from its parts, never as written: http or https or no scheme, a
// name of plain letters, digits, dots and hyphens, a port that is a number,
// and under a scheme a path of plain letters. Anything else is no address:
// a user, a query, a fragment, a space, a control, newline or bidi
// character, a letter outside ASCII, a bare word with neither scheme nor
// port. What it reaches stays that Mac's choice; what it is made of is not.
func builtHere(link string) (string, bool) {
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
