package ports

import (
	"strings"
	"testing"
)

// value: a right-to-left override, which draws the letters after it
// backwards, and a Cyrillic letter drawn as the Latin a.
const (
	bidiOverride = string(rune(0x202e))
	cyrillicA    = string(rune(0x430))
)

func TestAnAddressAnotherMacWroteIsBuiltAgainFromItsPartsOrIsNone(t *testing.T) {
	for _, plain := range []string{
		"https://example.com",
		"http://mac-mini.tail1234.ts.net:40001",
		"https://mac-mini.tail1234.ts.net/infra/8080/",
		"https://example.com/a_b/~c.d",
		"infra:5432",
		"192.168.64.7:22",
		"http://100.64.0.7:8080",
		"https://example.com/" + strings.Repeat("a", 256),
	} {
		if got, ok := BuiltHere(plain); !ok || got != plain {
			t.Errorf("the plain address %q is built as %q, %v: want itself", plain, got, ok)
		}
	}
	for said, written := range map[string]string{
		"no address":                     "",
		"a bare word":                    "infra",
		"a scheme that is not the web's": "javascript://alert.example",
		"a file":                         "file:///etc/passwd",
		"an option to a command":         "-oProxyCommand=id:22",
		"a name that opens on a dot":     "https://.example.com",
		"no name":                        "https://:443",
		"a user":                         "https://example.com@attacker.example",
		"a port that is no number":       "https://example.com:44x",
		"a port written with a sign":     "https://example.com:+443",
		"a port of zero":                 "https://example.com:0",
		"a port past the last":           "https://example.com:65536",
		"a query":                        "https://example.com/x?y=1",
		"a fragment":                     "https://example.com/x#y",
		"a path with no scheme":          "infra:5432/x",
		"a space":                        "https://example.com/x y",
		"a line":                         "https://example.com/x\nid",
		"a tab in its name":              "https://exam\tple.com",
		"a bidi override":                "https://attacker" + bidiOverride + ".example",
		"a letter outside ASCII":         "https://ex" + cyrillicA + "mple.com",
		"a bracketed number":             "https://[::1]:443",
		"a quote":                        "https://example.com/'x'",
		"a percent":                      "https://example.com/%0a",
		"the loopback address":           "http://127.0.0.1:40001",
		"another loopback address":       "127.8.8.8:22",
		"localhost":                      "http://localhost:8080",
		"localhost in capitals":          "https://LocalHost/x",
		"localhost with its dot":         "http://localhost.:8080",
		"a name under localhost":         "http://api.localhost:3000",
		"the address of no machine":      "http://0.0.0.0:8080",
		"the loopback written short":     "http://127.1:8080",
		"the loopback as one number":     "http://2130706433:8080",
		"the loopback in hexadecimal":    "http://0x7f.0.0.1:8080",
		"a path past the longest":        "https://example.com/" + strings.Repeat("a", 257),
	} {
		if got, ok := BuiltHere(written); ok || got != "" {
			t.Errorf("%q, %s, is built as the address %q", written, said, got)
		}
	}
}
