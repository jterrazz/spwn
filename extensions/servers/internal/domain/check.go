package domain

import (
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

// value: what Spwn asks to know a server is healthy, one of two: an http or https URL with a host, which answers
// healthy with a status under 400, or a host and a port, which answer healthy by accepting a connection.
type Check struct {
	URL  string
	Host string
	Port int
}

// value: a host as a check names it: a name of letters, digits, dots and dashes, never a dash first, or an address of
// version 6 written between brackets.
var (
	named   = regexp.MustCompile(`^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$`)
	address = regexp.MustCompile(`^\[[0-9A-Fa-f:.]+\]$`)
)

// invariant: a check is a URL of http or https with a host and nothing a shell or a terminal reads, or a host and a
// port from 1 to 65535; a host that opens with a dash is none, so no check is ever read as an option of the program
// that asks it.
func Parse(check string) (Check, bool) {
	if strings.ContainsFunc(check, func(r rune) bool { return r <= ' ' || r == 0x7f }) {
		return Check{}, false
	}
	if strings.HasPrefix(check, "http://") || strings.HasPrefix(check, "https://") {
		parsed, err := url.Parse(check)
		if err != nil || parsed.User != nil || !named.MatchString(parsed.Hostname()) && !address.MatchString("["+parsed.Hostname()+"]") {
			return Check{}, false
		}
		return Check{URL: parsed.String()}, true
	}
	at := strings.LastIndex(check, ":")
	if at < 0 {
		return Check{}, false
	}
	host, port := check[:at], check[at+1:]
	number, err := strconv.Atoi(port)
	if err != nil || number < 1 || number > 65535 || strconv.Itoa(number) != port {
		return Check{}, false
	}
	switch {
	case address.MatchString(host):
		host = host[1 : len(host)-1]
	case !named.MatchString(host):
		return Check{}, false
	}
	return Check{Host: host, Port: number}, true
}

// value: the command the machine runs to ask its check, bounded to five seconds: `curl` for a URL, with no redirect
// followed, and `nc -z` for a host and a port. It answers 0 when the check is healthy.
func (c Check) Probe() []string {
	if c.URL != "" {
		return []string{"curl", "-fsS", "-o", "/dev/null", "--max-time", "5", "--", c.URL}
	}
	return []string{"nc", "-z", "-w", "5", c.Host, strconv.Itoa(c.Port)}
}
