package domain

import (
	"slices"
	"testing"
)

// invariant: a check is an http or https URL with a host, or a host and a port from 1 to 65535; anything else, and
// anything a program could read as one of its options, is none.
func TestACheckIsAURLOrAHostAndAPort(t *testing.T) {
	for _, c := range []struct {
		check string
		probe []string
	}{
		{"https://web.example/health", []string{"curl", "-fsS", "-o", "/dev/null", "--max-time", "5", "--", "https://web.example/health"}},
		{"http://127.0.0.1:8080/", []string{"curl", "-fsS", "-o", "/dev/null", "--max-time", "5", "--", "http://127.0.0.1:8080/"}},
		{"http://[::1]:8080/up", []string{"curl", "-fsS", "-o", "/dev/null", "--max-time", "5", "--", "http://[::1]:8080/up"}},
		{"web:5432", []string{"nc", "-z", "-w", "5", "web", "5432"}},
		{"[fd00::1]:22", []string{"nc", "-z", "-w", "5", "fd00::1", "22"}},
	} {
		parsed, ok := Parse(c.check)
		if !ok || !slices.Equal(parsed.Probe(), c.probe) {
			t.Errorf("%s: %v, probe %q", c.check, ok, parsed.Probe())
		}
	}
	for _, check := range []string{
		"", "web", "web:", "web:0", "web:65536", "web:08", "web:http", ":80", "-e:80", "--exec=x:80",
		"ftp://web.example/", "https://", "https://user:secret@web.example/", "https://-o/", "http://web example/",
		"web\n:80", "fd00::1:22", "https://web.example/\x1b[2J",
	} {
		if _, ok := Parse(check); ok {
			t.Errorf("%q is held a check", check)
		}
	}
}
