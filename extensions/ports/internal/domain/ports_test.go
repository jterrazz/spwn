package domain_test

import (
	"testing"

	"spwn.sh/extensions/ports/internal/domain"
)

// invariant: an entry served on the same port, to the same audience and target but by the other scheme is someone
// else's: neither scheme matches the entry of the other.
func TestAnEntryServedByTheOtherSchemeIsNotTheOneSpwnSet(t *testing.T) {
	plain, err := domain.Read(`{"TCP":{"3000":{"HTTP":true}},"Web":{"box.tail0.ts.net:3000":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}`)
	if err != nil {
		t.Fatal(err)
	}
	secure, err := domain.Read(`{"TCP":{"3000":{"HTTPS":true}},"Web":{"box.tail0.ts.net:3000":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}`)
	if err != nil {
		t.Fatal(err)
	}
	https := domain.Entry{Port: 3000, Served: 3000, Target: domain.Target(3000)}
	http := https
	http.Plain = true
	for _, c := range []struct {
		name  string
		net   domain.Tailnet
		entry domain.Entry
		want  bool
	}{
		{"https on a plain listener", plain, https, false},
		{"http on an https listener", secure, http, false},
		{"http on a plain listener", plain, http, true},
		{"https on an https listener", secure, https, true},
	} {
		if got := c.net.Has(c.entry); got != c.want {
			t.Errorf("%s: Has %v, want %v", c.name, got, c.want)
		}
	}
}
