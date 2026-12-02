package secret_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"

	"spwn.sh/core/kernel/secret"
)

const plain = "hunter2-the-plain-text"

type carrier struct {
	Shown  secret.Value
	hidden secret.Value
}

// value: every form a value is printed in, each handed to fmt as an `any`, as a caller that does not know it holds a
// secret hands it: rule E-05 refuses the code that hands one knowingly.
func printed(v secret.Value) map[string]string {
	forms := map[string]any{"a value": v, "a pointer": &v, "a struct": carrier{Shown: v, hidden: v}, "a slice": []secret.Value{v}, "a map": map[string]secret.Value{"k": v}}
	out := map[string]string{}
	for _, verb := range []string{"%v", "%+v", "%#v", "%s", "%q", "%x", "%d", "%10s"} {
		for form, shown := range forms {
			out[verb+" of "+form] = fmt.Sprintf(verb, shown)
		}
	}
	var shown any = v
	out["Sprint"], out["Sprintln"] = fmt.Sprint(shown), fmt.Sprintln(shown)
	out["an error"] = errors.New(fmt.Sprint(shown)).Error()
	out["a wrapped error"] = fmt.Errorf("apply: %v", shown).Error()
	for form, marshalled := range forms {
		b, err := json.Marshal(marshalled)
		if err != nil {
			out["json of "+form] = "error " + err.Error()
			continue
		}
		out["json of "+form] = string(b)
	}
	text, _ := v.MarshalText()
	out["text"] = string(text)
	return out
}

func TestAValueNeverPrintsOrMarshalsInClear(t *testing.T) {
	for _, v := range []secret.Value{secret.Hold("vault:agent-password", []byte(plain)), secret.Hold("", []byte(plain))} {
		for how, s := range printed(v) {
			if strings.Contains(s, plain) || strings.Contains(s, fmt.Sprintf("%v", []byte(plain))) || strings.Contains(s, fmt.Sprintf("%x", plain)) {
				t.Errorf("%s printed the plain text: %q", how, s)
			}
		}
	}
	var held any = secret.Hold("vault:agent-password", []byte(plain))
	if got := fmt.Sprintf("%v %q %#v", held, held, held); got != `vault:agent-password "vault:agent-password" secret.Value("vault:agent-password")` {
		t.Errorf("a value does not print the name it is held under: %s", got)
	}
	for _, verb := range []string{"%s", "%+v", "%d", "%x"} {
		if got := fmt.Sprintf(verb, held); got != "vault:agent-password" {
			t.Errorf("%s prints %q, not the name", verb, got)
		}
	}
	if b, _ := json.Marshal(secret.Hold("", []byte(plain))); string(b) != `"withheld"` {
		t.Errorf("a value held under no name marshals as %s", b)
	}
}

func TestAValueOpensOnlyThroughReveal(t *testing.T) {
	v := secret.Hold("vault:x", []byte(plain))
	got := v.Reveal()
	if string(got) != plain {
		t.Fatalf("Reveal = %q", got)
	}
	got[0] = 'X'
	if !bytes.Equal(v.Reveal(), []byte(plain)) {
		t.Error("changing what Reveal returned changed the value")
	}
	if (secret.Value{}).Reveal() != nil || !(secret.Value{}).Empty() || !secret.Hold("x", nil).Empty() || v.Empty() {
		t.Error("an empty value is not empty, or a held one is")
	}
}

func TestAValueIsNeverReadFromADocument(t *testing.T) {
	var in struct {
		V    secret.Value
		Name string
	}
	if err := json.Unmarshal([]byte(`{"V":"`+plain+`","Name":"kept"}`), &in); err != nil || !in.V.Empty() || in.Name != "kept" {
		t.Errorf("a document holding the place of a secret was not read whole, or the value holds what was sent: %v", err)
	}
	if b, _ := json.Marshal(in.V); string(b) != `"withheld"` {
		t.Errorf("a value read from a document says %s", b)
	}
	text := secret.Hold("vault:x", []byte(plain))
	if err := text.UnmarshalText([]byte(plain)); err != nil || !text.Empty() || text.String() != secret.Marker {
		t.Errorf("a value read from a text holds what was sent: %v", err)
	}
}

// value: every issuer literal is built by join, so no file of the repository holds a string a push protection reads
// as a token.
func token(prefix, body string) string { return prefix + body }

func TestEachShapeIsWithheldAndTheWordsAroundIt(t *testing.T) {
	for _, c := range []struct{ shape, text, want string }{
		{"GitHub", "token " + token("g", "hp_A1b2C3") + " set", "token withheld set"},
		{"GitHub fine-grained", token("github"+"_pat_", "11ABCDEF_xyz"), "withheld"},
		{"Anthropic", "key=" + token("sk-"+"ant-", "api03-abc"), "key=withheld"},
		{"an sk- key", token("sk"+"-", "proj-"+strings.Repeat("x", 16)), "withheld"},
		{"an npm registry token", token("n", "pm_A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"), "withheld"},
		{"a Stripe key", token("sk"+"_live_", "A1b2C3d4E5f6G7h8I9j0"), "withheld"},
		{"a Stripe restricted key", token("rk"+"_test_", "A1b2C3d4E5f6G7h8I9j0"), "withheld"},
		{"Slack", token("xo"+"xb-", "1234-5678"), "withheld"},
		{"a Slack app token", token("xa"+"pp-", "1-A0123-456-abcdef"), "withheld"},
		{"a JWT", token("ey", "JhbGciOiJIUzI1NiJ9") + "." + token("ey", "JzdWIiOiIxIn0") + ".c2lnbmF0dXJl", "withheld"},
		{"an AWS key", "id " + token("AK"+"IA", "ABCDEFGHIJKLMNOP") + ".", "id withheld."},
		{"a private key", "-----BEGIN RSA " + "PRIVATE KEY-----\nabc\n-----END RSA " + "PRIVATE KEY-----\nafter", "withheld\nafter"},
		{"a URL's userinfo", "fetch refused for https://bot:hunter2@github.com/o/r", "fetch refused for https://withheld@github.com/o/r"},
		{"a password holding a slash", "https://bot:pa/ss@host/x", "https://withheld@host/x"},
		{"a token as a URL's user", "clone https://" + token("a1b2c3d4", "e5f6a7b8c9d0e1f2") + "@github.com/o/r", "clone https://withheld@github.com/o/r"},
		{"a token query", "GET /hook?id=4&token=hunter2 200", "GET /hook?id=4&token=withheld 200"},
		{"the query's other secret names", "GET /x?api_key=hunter2&client_secret=s3&sig=abc&X-Amz-Signature=f00&page=2 200", "GET /x?api_key=withheld&client_secret=withheld&sig=withheld&X-Amz-Signature=withheld&page=2 200"},
		{"an Authorization header", "Authorization: Bearer hunter2 sent", "Authorization: Bearer withheld sent"},
		{"an Authorization header in JSON", `{"Authorization": "Bearer hunter2"}`, `{"Authorization": "Bearer withheld"}`},
		{"a token in a URL's path", "post https://hooks.slack.com/services/T0AB12CD3/B0EF45GH6/" + token("a1B2c3D4", "e5F6g7H8i9J0k1L2"), "post https://hooks.slack.withheld"},
		{"a UUID", "machine 123e4567-e89b-12d3-a456-426614174000 gone", "machine withheld gone"},
		{"a bare base64 run", "pass QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0MTIz now", "pass withheld now"},
		{"a 32 hex run", "0123456789abcdef0123456789abcdef", "withheld"},
		{"a 40 hex run in capitals", strings.Repeat("A1B2C3D4E5", 4), "withheld"},
		{"a mixed base64url run of short segments", "set Ab3_dE5-fG7h_Ij9-kL1m_No3-pQ5r_St7-uV9w_Xy1 now", "set withheld now"},
		{"a mixed base64 run that starts at a slash", "pass /Ab3dE5fG7hIj9kL1mNo3pQ5rSt7uV9wXy1 now", "pass withheld now"},
		{"a GitLab token", token("gl"+"pat-", "A1b2C3d4E5f6G7h8I9j0"), "withheld"},
		{"a Google API key", token("AI"+"za", "SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6q"), "withheld"},
		{"a password holding an at", "https://bob:p@ssw0rd@host/x", "https://withheld@host/x"},
		{"a password before a scope's path", "https://bot:hunter2@registry.example/@scope/pkg", "https://withheld@registry.example/@scope/pkg"},
		{"a token as long as a test's name", "--- FAIL: Ab3dE5fG7hIj9kL1mNo3pQ5rSt7uV9wXy1zA2bC (0.01s)", "--- FAIL: withheld (0.01s)"},
		{"a password in a JSON value", `{"url":"https://bob:hunter2@host"}`, `{"url":"https://withheld@host"}`},
		{"a query named for a secret after any word", "GET /u?app_secret=hunter2hunter2&bot_token=1234 200", "GET /u?app_secret=withheld&bot_token=withheld 200"},
		{"a passphrase of capitalised words", "pass CorrectHorseBatteryStapleZebraLimeTango2024 now", "pass withheld now"},
		{"a password of digits and a semicolon", "https://admin:2024;Winter@db.internal/x", "https://withheld@db.internal/x"},
		{"a password after a domain's user", "open smb://CORP;bob:hunter2@nas/share", "open smb://withheld@nas/share"},
	} {
		got, withheld := secret.Screen(c.text)
		if got != c.want || !withheld {
			t.Errorf("%s: Screen(%q) = %q, %v; want %q, true", c.shape, c.text, got, withheld, c.want)
		}
	}
}

func TestTheMachinesOwnDataIsShown(t *testing.T) {
	hex40, hex64 := strings.Repeat("0a1b2c3d4e", 4), strings.Repeat("0a1b2c3d", 8)
	for _, text := range []string{
		"/srv/build/0123456789abcdef0123456789abcdef/x",
		"~build/" + strings.Repeat("ab12", 9),
		"spwn v3.1.0-144-g833ff9985 (" + hex40 + ")",
		"ghcr.io/cirruslabs/macos@sha256:" + strings.Repeat("A1b2", 16),
		"commit " + hex40,
		"digest " + hex64,
		"SHA256:76MCcfWNZv0Ixcc4fM0b6Ue1o8l7W1Xo0n3zKhK1Vy4",
		"you@example.com, read:org, git@github.com:o/r.git",
		"machine spwn-gate-cold-2026-11-13-redaction not found",
		"refs/heads/feat/redaction-pre-verify1-2026-11-13",
		"ssh://git@github.com/o/r.git",
		"http://localhost:4873/@jterrazz/x-2026-11-13-release-candidate",
		"/private/tmp/run/1f4e8ae8-830c-45f6-8826-69e96d7c385b/scratchpad",
		"GET /x?keyboard=qwerty&monkey=banana&turkey=1",
		"ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl you@example.com",
		"\"integrity\": \"sha512-z4PhNX7vuL3xVChQ1m2AB9Yg5AULVxXcg/SpIdNs6c5H0NE8XYXysP+DGNKHfuwvY7kxvUdBeoGlODJ6+SfaPg==\"",
		"open https://github.com/Homebrew/homebrew-core/commit/" + hex40,
		"curl -fsSL https://github.com/NixOS/nix/releases/download/2.24.9/nix-2.24.9.tar.xz",
		"--- FAIL: TestTripwireCatchesAnAnswerWith2Secrets (0.01s)",
		`{"url":"https://example.com:8080","email":"a@b.com"}`,
		"https://x.io:8080,2024-01-01T10:00:00,me@x.io",
		"http://[fe80::1]:80/a@b",
	} {
		if got, withheld := secret.Screen(text); got != text || withheld {
			t.Errorf("Screen(%q) = %q, %v: a machine's own data was withheld", text, got, withheld)
		}
	}
}

func TestAScreenKeepsItsLines(t *testing.T) {
	text := "line one\n\tkey " + token("g", "ho_abc") + "\nline three"
	if got, _ := secret.Screen(text); got != "line one\n\tkey withheld\nline three" {
		t.Errorf("Screen moved the lines: %q", got)
	}
}

func TestIssuedIsTheShapesThatNameTheirIssuer(t *testing.T) {
	for _, text := range []string{token("g", "hs_abc"), token("xo"+"xp-", "1-2"), "x -----BEGIN OPENSSH " + "PRIVATE KEY----- y", token("AI"+"za", "SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6q")} {
		if !secret.Issued(text) {
			t.Errorf("%q names its issuer, Issued said no", text)
		}
	}
	for _, text := range []string{"QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo0MTIz", "https://bot:hunter2@host/", "disk-usage", "123e4567-e89b-12d3-a456-426614174000"} {
		if secret.Issued(text) {
			t.Errorf("%q names no issuer, Issued said yes", text)
		}
	}
}

func TestKeptIsScreensWordsWithoutTheFlag(t *testing.T) {
	text := "key " + token("g", "ho_abc") + " after"
	want, _ := secret.Screen(text)
	if got := secret.Kept(text); got != want || got == text {
		t.Errorf("Kept(%q) = %q, want %q", text, got, want)
	}
}

func TestAWordOfManyURLsIsShownWholeAndReadOnce(t *testing.T) {
	var b strings.Builder
	b.WriteString(`{"links":[`)
	for range 20000 {
		b.WriteString(`{"url":"https://x.dev/a","by":"a@b.com"},`)
	}
	b.WriteString(`{}]}`)
	if got := secret.Kept(b.String()); got != b.String() {
		t.Errorf("a compact JSON of %d bytes was changed by its screen", b.Len())
	}
}
