package domain

import (
	"net/url"
	"regexp"
	"strings"

	"spwn.sh/primitives/library/contract"
)

// value: the git address of a shared source, as it was checked: over https or ssh alone.
type Address string

// value: the short ssh form git reads, `user@host:path`, which names no scheme.
var scp = regexp.MustCompile(`^([A-Za-z0-9._-]+@)?[A-Za-z0-9.-]+:[^/][^\s]*$`)

// invariant: a shared source is a repository reached over https or ssh, and nothing else: no path, no `file://`, no
// `http://`, no transport git would run as a program. An address that carries a sign-in is refused, and the
// refusal never repeats what it carried.
func Addressed(written string) (Address, error) {
	if strings.ContainsAny(written, " \t\n") || strings.HasPrefix(written, "-") || strings.Contains(written, "::") {
		return "", contract.BadAddress.Of(hidden(written))
	}
	if !strings.Contains(written, "://") {
		if !scp.MatchString(written) || strings.HasPrefix(written, "/") || strings.HasPrefix(written, ".") || strings.HasPrefix(written, "~") {
			return "", contract.BadAddress.Of(hidden(written))
		}
		user, _, _ := strings.Cut(written, "@")
		if strings.Contains(written, "@") && strings.Contains(user, ":") {
			return "", contract.SignedAddress.Of(hidden(written))
		}
		return Address(written), nil
	}
	parsed, err := url.Parse(written)
	if err != nil || parsed.Hostname() == "" || parsed.Opaque != "" {
		return "", contract.BadAddress.Of(hidden(written))
	}
	switch parsed.Scheme {
	case "https":
		if parsed.User != nil {
			return "", contract.SignedAddress.Of(hidden(written))
		}
	case "ssh":
		if _, hasPassword := parsed.User.Password(); hasPassword {
			return "", contract.SignedAddress.Of(hidden(written))
		}
	default:
		return "", contract.BadAddress.Of(hidden(written))
	}
	return Address(written), nil
}

// invariant: what an address carried before its host is never said back.
func hidden(written string) string {
	scheme, rest, hasScheme := strings.Cut(written, "://")
	if !hasScheme {
		if user, host, signed := strings.Cut(written, "@"); signed && !strings.Contains(user, "/") {
			return "…@" + host
		}
		return written
	}
	if _, host, signed := strings.Cut(rest, "@"); signed {
		return scheme + "://…@" + host
	}
	return written
}

// value: the same repository, written another way: its host and its path, without `.git`, a trailing slash or the
// user of ssh, compared without case for the host.
func (a Address) Same(other Address) bool { return a.key() == other.key() }

func (a Address) key() string {
	written := string(a)
	host, repository := "", written
	if _, rest, hasScheme := strings.Cut(written, "://"); hasScheme {
		if _, after, signed := strings.Cut(rest, "@"); signed {
			rest = after
		}
		host, repository, _ = strings.Cut(rest, "/")
	} else {
		if _, after, signed := strings.Cut(written, "@"); signed {
			written = after
		}
		host, repository, _ = strings.Cut(written, ":")
	}
	repository = strings.TrimSuffix(strings.TrimSuffix(strings.Trim(repository, "/"), ".git"), "/")
	return strings.ToLower(host) + "/" + repository
}
