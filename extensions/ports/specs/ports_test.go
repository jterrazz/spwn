package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/ports"
	"spwn.sh/extensions/ports/contract"
	"spwn.sh/extensions/ports/internal/application"
	"spwn.sh/extensions/ports/page"
	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
	"spwn.sh/specs/systems/released"
)

// value: the name the node of every signed-in machine is reached at on its tailnet.
const node = "box.tail0.ts.net"

// value: a machine whose commands may be made to fail: a command named in `down` could not run, as on a machine whose
// Tailscale does not answer, until it is taken out; one named in `hung` never ends until it is told to stop.
type flaky struct {
	*extensiontest.Machine
	down map[string]bool
	hung map[string]bool
}

func (f *flaky) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	switch said := strings.Join(command, " "); {
	case f.down[said]:
		return extension.Ran{}, errors.New("tailscale does not answer")
	case f.hung[said]:
		<-ctx.Done()
		return extension.Ran{}, ctx.Err()
	}
	return f.Machine.Run(ctx, command...)
}

// value: a Mac signed in to a tailnet that serves what `served` says, each port by its target and whether it funnels.
func signedIn(served map[program.Port]program.Target) *flaky {
	mac := systems.MacOS()
	mac.Ground.Node = node
	mac.Ground.Shares = served
	return &flaky{Machine: extensiontest.NewMachine("box", ports.Extension()).On(mac), down: map[string]bool{}, hung: map[string]bool{}}
}

// value: what the tailnet of the machine serves, one line an entry: its port, its target, `funnel` when the internet
// reaches it, and `http` when it is served over plain http, read through the model's own `serve status`.
func tailnet(t *testing.T, machine extension.Machine) []string {
	t.Helper()
	ran, err := machine.Run(context.Background(), "tailscale", "serve", "status", "--json")
	if err != nil || ran.Exit != 0 {
		t.Fatalf("the tailnet was not read: %+v, %v", ran, err)
	}
	var said struct {
		TCP map[string]struct{ HTTP bool } `json:"TCP"`
		Web map[string]struct {
			Handlers map[string]struct{ Proxy string } `json:"Handlers"`
		} `json:"Web"`
		AllowFunnel map[string]bool `json:"AllowFunnel"`
	}
	if err := json.Unmarshal([]byte(ran.Output), &said); err != nil {
		t.Fatal(err)
	}
	lines := []string{}
	for _, at := range slices.Sorted(maps.Keys(said.Web)) {
		_, port, _ := strings.Cut(at, ":")
		line := port + " " + said.Web[at].Handlers["/"].Proxy
		if said.AllowFunnel[at] {
			line += " funnel"
		}
		if said.TCP[port].HTTP {
			line += " http"
		}
		lines = append(lines, line)
	}
	return lines
}

func shared(answered contract.Ports) []string {
	lines := []string{}
	for _, share := range answered.Shares {
		lines = append(lines, fmt.Sprintf("%d %s %s", share.Port, share.To, share.Link))
	}
	return lines
}

func share(t *testing.T, p *application.Ports, machine extension.Machine, port, to string) contract.Ports {
	t.Helper()
	answered, err := p.Share(context.Background(), machine, contract.ShareInput{Port: port, To: to})
	if err != nil {
		t.Fatalf("share %s to %q: %v", port, to, err)
	}
	return answered
}

func TestTheExtensionConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, ports.Extension())
}

// invariant: a private share asks nothing, as the approved command says (`spwn ports share <port> [--to <audience>]`);
// a public share, which the internet reaches, asks its audience typed again, `--confirm public`, matched by the
// engine like every word: with no word, or another, or a yes, nothing is served, so a caller that gives no word, a
// paired Mac among them, shares nothing to the internet. A private share takes no `--confirm`.
func TestAPublicShareAsksItsAudienceTypedAgain(t *testing.T) {
	machine := signedIn(nil)
	for _, said := range []struct{ words, refused []string }{
		{[]string{"--to", "public"}, []string{"confirmation.word-needed: public", "anyone on the internet"}},
		{[]string{"--to", "public", "--confirm", "3000"}, []string{"confirmation.mismatch: 3000"}},
		{[]string{"--to", "public", "--yes"}, []string{"command.bad-usage"}},
		{[]string{"--to", "private", "--confirm", "public"}, []string{"command.bad-usage"}},
	} {
		exit, _, refused := machine.Command(append([]string{"ports", "share", "--on", "box", "3000"}, said.words...)...)
		for _, part := range said.refused {
			if exit == 0 || !strings.Contains(refused, part) {
				t.Errorf("%q: exit %d, %q, want %q in it", said.words, exit, refused, part)
			}
		}
	}
	if got := tailnet(t, machine); len(got) != 0 {
		t.Fatalf("a share refused is served: %q", got)
	}
	if exit, answered, refused := machine.Command("ports", "share", "--on", "box", "3000", "--to", "public", "--confirm", "public"); exit != 0 || !strings.Contains(answered, `"link":"https://box.tail0.ts.net/"`) {
		t.Errorf("--to public --confirm public: exit %d, %q, %q", exit, answered, refused)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"443 http://127.0.0.1:3000 funnel"}) {
		t.Errorf("the tailnet serves %q", got)
	}
}

// invariant: a share that names no audience reaches the private network, as the command's words say, never the
// internet; and a share of the machine alone asks nothing of the tailnet.
func TestAShareThatNamesNoAudienceReachesThePrivateNetwork(t *testing.T) {
	p, machine := application.New(), signedIn(nil)
	if got := shared(share(t, p, machine, "3000", "")); !slices.Equal(got, []string{"3000 private https://box.tail0.ts.net:3000/"}) {
		t.Errorf("got %q", got)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"3000 http://127.0.0.1:3000"}) {
		t.Errorf("the tailnet serves %q", got)
	}
	asked := signedIn(nil)
	if exit, answered, refused := asked.Command("ports", "share", "--on", "box", "4000"); exit != 0 || !strings.Contains(answered, `"to":"private"`) {
		t.Errorf("no audience: exit %d, %q, %q", exit, answered, refused)
	}
	if got := tailnet(t, asked); !slices.Equal(got, []string{"4000 http://127.0.0.1:4000"}) {
		t.Errorf("no audience, the tailnet serves %q", got)
	}
	alone := signedIn(nil)
	share(t, application.New(), alone, "3000", contract.Local)
	if len(alone.Ran) != 0 {
		t.Errorf("a share of the machine alone ran %q", alone.Ran)
	}
}

// invariant: the machine's ssh and the ports of the system are never shared, and a word that is no port is refused,
// each before anything runs.
func TestReservedPortsAndWordsThatAreNoPortAreRefused(t *testing.T) {
	cases := map[string]string{
		"22":    "ports.reserved: box: 22",
		"80":    "ports.reserved: box: 80",
		"1023":  "ports.reserved: box: 1023",
		"0":     "ports.not-a-port: 0",
		"65536": "ports.not-a-port: 65536",
		"03000": "ports.not-a-port: 03000",
		"web":   "ports.not-a-port: web",
	}
	for port, want := range cases {
		machine := signedIn(nil)
		_, err := application.New().Share(context.Background(), machine, contract.ShareInput{Port: port, To: contract.Public})
		if err == nil || err.Error() != want {
			t.Errorf("%s: got %v, want %q", port, err, want)
		}
		if len(machine.Ran) != 0 {
			t.Errorf("%s: ran %q", port, machine.Ran)
		}
	}
	if _, err := application.New().Share(context.Background(), signedIn(nil), contract.ShareInput{Port: "3000", To: "everyone"}); err == nil || err.Error() != "ports.unknown-audience: everyone" {
		t.Errorf("an audience of no name: %v", err)
	}
}

// invariant: a share beyond the machine needs Tailscale signed in: logged out, it is refused before anything is
// served, and the machine alone is still offered.
func TestAShareBeyondAMachineSignedOutIsRefused(t *testing.T) {
	machine := extensiontest.NewMachine("box", ports.Extension()).On(systems.Ubuntu())
	p := application.New()
	if _, err := p.Share(context.Background(), machine, contract.ShareInput{Port: "3000", To: contract.Private}); err == nil || err.Error() != "ports.signed-out: box" {
		t.Errorf("got %v", err)
	}
	if !slices.Equal(machine.Ran, []string{"tailscale status"}) {
		t.Errorf("ran %q", machine.Ran)
	}
	share(t, p, machine, "3000", contract.Local)
}

// value: the paths that drop what a share serves on the tailnet, each run on a machine that serves port 3000 by the
// mode said: taken back by the call that drops it, or found gone by the beat after something outside Spwn took it.
var paths = []struct {
	name  string
	drop  func(context.Context, *application.Ports, *flaky, string) (contract.Ports, error)
	after []string
}{
	{"unshared", func(ctx context.Context, p *application.Ports, m *flaky, _ string) (contract.Ports, error) {
		return p.Unshare(ctx, m, contract.PortInput{Port: "3000"})
	}, nil},
	{"narrowed to the machine", func(ctx context.Context, p *application.Ports, m *flaky, _ string) (contract.Ports, error) {
		return p.Share(ctx, m, contract.ShareInput{Port: "3000", To: contract.Local})
	}, []string{"3000 local http://localhost:3000"}},
	{"moved to the other audience", func(ctx context.Context, p *application.Ports, m *flaky, to string) (contract.Ports, error) {
		other := map[string]string{contract.Private: contract.Public, contract.Public: contract.Private}[to]
		return p.Share(ctx, m, contract.ShareInput{Port: "3000", To: other})
	}, nil},
	{"gone with its machine", func(ctx context.Context, p *application.Ports, m *flaky, to string) (contract.Ports, error) {
		verb, port := "serve", "3000"
		if to == contract.Public {
			verb, port = "funnel", "443"
		}
		if _, err := m.Machine.Run(ctx, "tailscale", verb, "--https", port, "off"); err != nil {
			return contract.Ports{}, err
		}
		if err := p.Tick(ctx, m, time.Time{}); err != nil {
			return contract.Ports{}, err
		}
		return p.List(ctx, m, contract.ListInput{})
	}, []string{}},
}

// value: what the tailnet serves of port 3000 by each mode, and the mode it is moved to by the other audience.
var modes = map[string]struct{ entry, moved, link string }{
	contract.Private: {"3000 http://127.0.0.1:3000", "443 http://127.0.0.1:3000 funnel", "https://box.tail0.ts.net:3000/"},
	contract.Public:  {"443 http://127.0.0.1:3000 funnel", "3000 http://127.0.0.1:3000", "https://box.tail0.ts.net/"},
}

// invariant: K11. Every path that drops what a share serves takes its entry back from the tailnet, in the mode it was
// served in, and leaves nothing of it there: a share moved to another audience is served in the new mode alone.
func TestEveryPathThatDropsAShareTakesItsEntryBackInTheModeItWasServedIn(t *testing.T) {
	for _, path := range paths {
		for _, to := range []string{contract.Private, contract.Public} {
			t.Run(path.name+", "+to, func(t *testing.T) {
				ctx, p, machine := context.Background(), application.New(), signedIn(nil)
				if got := shared(share(t, p, machine, "3000", to)); !slices.Equal(got, []string{"3000 " + to + " " + modes[to].link}) {
					t.Fatalf("shared %q", got)
				}
				answered, err := path.drop(ctx, p, machine, to)
				if err != nil {
					t.Fatal(err)
				}
				want := []string{}
				if path.name == "moved to the other audience" {
					want = []string{modes[to].moved}
				}
				if got := tailnet(t, machine); !slices.Equal(got, want) {
					t.Errorf("the tailnet serves %q, want %q", got, want)
				}
				if path.after != nil && !slices.Equal(shared(answered), path.after) {
					t.Errorf("the shares say %q, want %q", shared(answered), path.after)
				}
				if len(answered.Owed) != 0 {
					t.Errorf("owed %+v", answered.Owed)
				}
			})
		}
	}
}

// invariant: K11. An unshare the tailnet does not take back is owed: the share is forgotten at once, its entry holds
// its port from every other share, and each beat asks the tailnet again, in the mode it was served in, until it goes.
func TestAnUnshareTheTailnetFailsIsOwedAndTakenBackAtTheNextBeat(t *testing.T) {
	for _, to := range []string{contract.Private, contract.Public} {
		t.Run(to, func(t *testing.T) {
			ctx, p, machine := context.Background(), application.New(), signedIn(nil)
			share(t, p, machine, "3000", to)
			off := map[string]string{contract.Private: "tailscale serve --https 3000 off", contract.Public: "tailscale funnel --https 443 off"}[to]
			machine.down[off] = true
			_, err := p.Unshare(ctx, machine, contract.PortInput{Port: "3000"})
			if want := "ports.still-shared: box: 3000, still reached by " + to; err == nil || err.Error() != want {
				t.Fatalf("got %v, want %q", err, want)
			}
			listed, err := p.List(ctx, machine, contract.ListInput{})
			if err != nil || len(listed.Shares) != 0 || len(listed.Owed) != 1 || listed.Owed[0].To != to {
				t.Fatalf("listed %+v, %v", listed, err)
			}
			if err := p.Tick(ctx, machine, time.Time{}); err != nil {
				t.Fatal(err)
			}
			if got := tailnet(t, machine); !slices.Equal(got, []string{modes[to].entry}) {
				t.Errorf("a beat while the tailnet still fails: %q", got)
			}
			delete(machine.down, off)
			if err := p.Tick(ctx, machine, time.Time{}); err != nil {
				t.Fatal(err)
			}
			if got := tailnet(t, machine); len(got) != 0 {
				t.Errorf("the beat after left %q", got)
			}
			if listed, _ := p.List(ctx, machine, contract.ListInput{}); len(listed.Owed) != 0 || len(listed.Shares) != 0 {
				t.Errorf("listed %+v", listed)
			}
		})
	}
}

// invariant: K11. A stale entry gives its port to no share: while an unshare of port 8000 is owed, a private share
// of 8000 is refused, and a public share takes the next port the internet reaches rather than the stale 443.
func TestAStaleEntryGivesItsPortToNoShare(t *testing.T) {
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	share(t, p, machine, "8000", contract.Public)
	share(t, p, machine, "9000", contract.Private)
	machine.down["tailscale funnel --https 443 off"] = true
	machine.down["tailscale serve --https 9000 off"] = true
	_, _ = p.Unshare(ctx, machine, contract.PortInput{Port: "8000"})
	_, _ = p.Unshare(ctx, machine, contract.PortInput{Port: "9000"})
	if _, err := p.Share(ctx, machine, contract.ShareInput{Port: "9000", To: contract.Private}); err == nil || err.Error() != "ports.taken: box: 9000" {
		t.Errorf("a private share on a stale port: %v", err)
	}
	if got := shared(share(t, p, machine, "3000", contract.Public)); !slices.Equal(got, []string{"3000 public https://box.tail0.ts.net:8443/"}) {
		t.Errorf("a public share beside a stale funnel: %q", got)
	}
}

// invariant: a change of what a share serves takes the old entry back first: when the tailnet does not, nothing
// changes, the share is still what it was, and the call says so.
func TestAShareMovedWhileItsOldEntryCannotBeTakenBackStaysAsItWas(t *testing.T) {
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	share(t, p, machine, "3000", contract.Private)
	machine.down["tailscale serve --https 3000 off"] = true
	_, err := p.Share(ctx, machine, contract.ShareInput{Port: "3000", To: contract.Public})
	if err == nil || err.Error() != "ports.still-shared: box: 3000, still reached by private" {
		t.Fatalf("got %v", err)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"3000 http://127.0.0.1:3000"}) {
		t.Errorf("the tailnet serves %q", got)
	}
	if listed, _ := p.List(ctx, machine, contract.ListInput{}); !slices.Equal(shared(listed), []string{"3000 private https://box.tail0.ts.net:3000/"}) {
		t.Errorf("listed %q", shared(listed))
	}
}

// invariant: an entry someone else put on the tailnet is never taken back nor given to a share: a public share takes
// the next free port the internet reaches, and its unshare leaves the other entry served.
func TestAnEntryOfSomeoneElseIsNeverTakenBackNorTaken(t *testing.T) {
	ctx, p := context.Background(), application.New()
	machine := signedIn(map[program.Port]program.Target{443: {Port: 9999, Funnel: true}, 8443: {Port: 9998, Funnel: true}})
	if got := shared(share(t, p, machine, "3000", contract.Public)); !slices.Equal(got, []string{"3000 public https://box.tail0.ts.net:10000/"}) {
		t.Errorf("got %q", got)
	}
	if _, err := p.Share(ctx, machine, contract.ShareInput{Port: "4000", To: contract.Public}); err == nil || err.Error() != "ports.no-funnel-port: box: 4000" {
		t.Errorf("a fourth funnel: %v", err)
	}
	if _, err := p.Unshare(ctx, machine, contract.PortInput{Port: "3000"}); err != nil {
		t.Fatal(err)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"443 http://127.0.0.1:9999 funnel", "8443 http://127.0.0.1:9998 funnel"}) {
		t.Errorf("the tailnet serves %q", got)
	}
	if err := p.Tick(ctx, machine, time.Time{}); err != nil {
		t.Fatal(err)
	}
	if got := tailnet(t, machine); len(got) != 2 {
		t.Errorf("a beat took back %q", got)
	}
	share(t, p, machine, "5000", contract.Private)
	for _, by := range [][]string{{"tailscale", "serve", "--https", "5000", "off"}, {"tailscale", "serve", "--bg", "--https", "5000", "http://127.0.0.1:5001"}} {
		if _, err := machine.Machine.Run(ctx, by...); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := p.Unshare(ctx, machine, contract.PortInput{Port: "5000"}); err != nil {
		t.Fatal(err)
	}
	if got := tailnet(t, machine); !slices.Contains(got, "5000 http://127.0.0.1:5001") {
		t.Errorf("the entry put in the place of Spwn's on 5000 was taken back: %q", got)
	}
}

// invariant: a tailnet that could not be read gives out no port: the share is refused, nothing is served, and the
// share asked again once the tailnet answers takes its port then.
func TestATailnetNeverReadGivesOutNoPort(t *testing.T) {
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	machine.down["tailscale serve status --json"] = true
	if _, err := p.Share(ctx, machine, contract.ShareInput{Port: "3000", To: contract.Public}); err == nil || err.Error() != "ports.unreadable: box: tailscale does not answer" {
		t.Errorf("got %v", err)
	}
	delete(machine.down, "tailscale serve status --json")
	if got := tailnet(t, machine); len(got) != 0 {
		t.Errorf("an unread tailnet served %q", got)
	}
	if got := shared(share(t, p, machine, "3000", contract.Public)); !slices.Equal(got, []string{"3000 public https://box.tail0.ts.net/"}) {
		t.Errorf("got %q", got)
	}
}

// value: the bound the proofs of a program that never answers cut it off at.
const bound = 50 * time.Millisecond

// invariant: a program of the machine that never answers is cut off at the bound and the call says which: the list of
// the listeners, Tailscale's status, what it serves, a share it is asked to serve, and a take-back, which leaves the
// share owed.
func TestAProgramThatNeverAnswersIsCutOffAtTheBound(t *testing.T) {
	cases := []struct {
		hung, want string
		call       func(context.Context, *application.Ports, *flaky) error
	}{
		{"lsof -nP -iTCP -sTCP:LISTEN -Fn", "ports.unreadable: box: `lsof -nP -iTCP -sTCP:LISTEN -Fn` did not answer within 50ms", func(ctx context.Context, p *application.Ports, m *flaky) error {
			_, err := p.List(ctx, m, contract.ListInput{})
			return err
		}},
		{"tailscale status", "ports.unreadable: box: `tailscale status` did not answer within 50ms", func(ctx context.Context, p *application.Ports, m *flaky) error {
			_, err := p.Share(ctx, m, contract.ShareInput{Port: "3000"})
			return err
		}},
		{"tailscale serve status --json", "ports.unreadable: box: `tailscale serve status --json` did not answer within 50ms", func(ctx context.Context, p *application.Ports, m *flaky) error {
			_, err := p.Share(ctx, m, contract.ShareInput{Port: "3000"})
			return err
		}},
		{"tailscale serve --bg --https 3000 http://127.0.0.1:3000", "ports.unreadable: box: `tailscale serve --bg --https 3000 http://127.0.0.1:3000` did not answer within 50ms", func(ctx context.Context, p *application.Ports, m *flaky) error {
			_, err := p.Share(ctx, m, contract.ShareInput{Port: "3000"})
			return err
		}},
		{"tailscale serve --https 3000 off", "ports.still-shared: box: 3000, still reached by private", func(ctx context.Context, p *application.Ports, m *flaky) error {
			_, err := p.Unshare(ctx, m, contract.PortInput{Port: "3000"})
			return err
		}},
	}
	for _, c := range cases {
		t.Run(c.hung, func(t *testing.T) {
			p, machine := application.New(), signedIn(nil)
			p.Bound = bound
			if strings.HasSuffix(c.hung, " off") {
				share(t, p, machine, "3000", contract.Private)
			}
			machine.hung[c.hung] = true
			if err := c.call(context.Background(), p, machine); err == nil || err.Error() != c.want {
				t.Errorf("got %v, want %q", err, c.want)
			}
		})
	}
}

// invariant: the page says who reaches each port by its audience, the wider the louder, each declared port as public,
// and each entry still owed as still served. Each port that listens, and it alone, is shared from its row, asking
// nothing, by its machine and its port; the page has no other button.
func TestThePageSaysWhoReachesEachPort(t *testing.T) {
	answer, _ := json.Marshal(contract.Ports{
		Machine:  "box",
		Shares:   []contract.Shared{{Port: 3000, To: contract.Local, Link: "http://localhost:3000"}, {Port: 4000, To: contract.Public, Link: "https://box.tail0.ts.net/"}},
		Declared: []contract.Declared{{Port: 8080, Via: "lan"}},
		Owed:     []contract.Owed{{Port: 5000, Served: 5000, To: contract.Private}},
		Listening: []contract.Listening{
			{Port: 8080, Reach: contract.NeedsYou, On: []string{"*"}},
			{Port: 9000, Reach: contract.Private, On: []string{"100.64.0.1"}},
		},
	})
	document, err := page.Ports(answer)
	if err != nil {
		t.Fatal(err)
	}
	drawn, _ := json.Marshal(document)
	for _, said := range []string{`"This machine only"`, `"Public"`, `"Public · declared"`, `"Private · still served"`, `"tone":"warn"`, `"Needs you"`, `"tone":"bad"`, `"listens on every interface"`, `"listens on 100.64.0.1"`} {
		if !strings.Contains(string(drawn), said) {
			t.Errorf("the page does not say %s: %s", said, drawn)
		}
	}
	var pressed []string
	for _, row := range document.Blocks[0].(extension.Table).Rows {
		if act, ok := row[len(row)-1].(extension.Pressed); ok {
			ask := act.Action.(extension.Ask)
			pressed = append(pressed, fmt.Sprintf("%s %s %s:%s %s", ask.Call, ask.Asks.Kind, ask.Arguments["machine"], ask.Arguments["port"], ask.Label))
		}
	}
	if want := []string{"ports.share none box:8080 Share", "ports.share none box:9000 Share"}; !slices.Equal(pressed, want) || len(document.Actions) != 0 {
		t.Errorf("the rows press %q and the page has %d buttons, want %q and none", pressed, len(document.Actions), want)
	}
}

// value: a machine of the system signed in to a tailnet, whose programs listen on each address and port said.
func listening(system systems.System, on ...program.Listener) *flaky {
	system.Ground.Node = node
	system.Ground.Listening = on
	return &flaky{Machine: extensiontest.NewMachine("box", ports.Extension()).On(system), down: map[string]bool{}, hung: map[string]bool{}}
}

func listed(answered contract.Ports) []string {
	lines := []string{}
	for _, port := range answered.Listening {
		lines = append(lines, fmt.Sprintf("%d %s %s", port.Port, port.Reach, strings.Join(port.On, ",")))
	}
	return lines
}

// invariant: the list says, of every port a program listens on, who reaches it, the widest of its addresses: one
// on every interface or on an address of the network around needs you, one on the tailnet's address alone is private,
// and one on the loopback alone is the machine's, listed only with `--all`. A port shared or declared is listed as
// such and not again; a port only one of the addresses of which is the loopback is as wide as its widest.
func TestTheListSaysWhoReachesEveryPortThatListens(t *testing.T) {
	for _, system := range systems.All() {
		t.Run(system.Name, func(t *testing.T) {
			ctx, p := context.Background(), application.New()
			machine := listening(system,
				program.Listener{Address: "127.0.0.1", Port: 3000},
				program.Listener{Address: "127.0.0.1", Port: 5432},
				program.Listener{Address: "::1", Port: 5432},
				program.Listener{Address: "0.0.0.0", Port: 8080},
				program.Listener{Address: "127.0.0.1", Port: 8081},
				program.Listener{Address: "192.168.1.20", Port: 8081},
				program.Listener{Address: "100.64.0.1", Port: 9000},
				program.Listener{Address: "::", Port: 9100},
				program.Listener{Address: "127.0.0.1", Port: 9200},
			)
			share(t, p, machine, "3000", contract.Private)
			if _, err := p.Declare(ctx, machine, contract.DeclareInput{Port: "9200", Via: "lan"}); err != nil {
				t.Fatal(err)
			}
			answered, err := p.List(ctx, machine, contract.ListInput{})
			want := []string{"8080 needs-you *", "8081 needs-you 127.0.0.1,192.168.1.20", "9000 private 100.64.0.1", "9100 needs-you *"}
			if err != nil || !slices.Equal(listed(answered), want) {
				t.Errorf("listed %q, %v, want %q", listed(answered), err, want)
			}
			if !slices.Equal(shared(answered), []string{"3000 private https://box.tail0.ts.net:3000/"}) {
				t.Errorf("shared %q", shared(answered))
			}
			answered, err = p.List(ctx, machine, contract.ListInput{All: "true"})
			want = []string{"5432 local 127.0.0.1,::1", "8080 needs-you *", "8081 needs-you 127.0.0.1,192.168.1.20", "9000 private 100.64.0.1", "9100 needs-you *"}
			if err != nil || !slices.Equal(listed(answered), want) {
				t.Errorf("--all listed %q, %v, want %q", listed(answered), err, want)
			}
		})
	}
}

// invariant: a machine whose listeners cannot be read lists nothing and says so, and a machine where nothing listens
// lists no port.
func TestAMachineWhoseListenersCannotBeReadListsNothing(t *testing.T) {
	for _, system := range systems.All() {
		t.Run(system.Name, func(t *testing.T) {
			ctx, p, machine := context.Background(), application.New(), listening(system)
			if answered, err := p.List(ctx, machine, contract.ListInput{All: "true"}); err != nil || len(answered.Listening) != 0 {
				t.Errorf("nothing listens: %+v, %v", answered, err)
			}
			machine.down["uname -s"] = true
			if _, err := p.List(ctx, machine, contract.ListInput{}); err == nil || err.Error() != "ports.unreadable: box: tailscale does not answer" {
				t.Errorf("unread: %v", err)
			}
		})
	}
}

// invariant: `ports https off` serves every private share of the machine, those made after it included, over plain
// http with an `http://` link, each old entry taken back first by the scheme it was served in; a public share stays
// https, the one scheme Funnel takes; `on` serves them over https again. A switch to the scheme in force changes
// nothing, and a word other than on and off is refused before anything runs.
func TestHTTPSOffServesThePrivateSharesPlainAndOnServesThemBack(t *testing.T) {
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	share(t, p, machine, "3000", contract.Private)
	share(t, p, machine, "4000", contract.Public)
	answered, err := p.HTTPS(ctx, machine, contract.HTTPSInput{State: "off"})
	if err != nil || answered.HTTPS || !slices.Equal(shared(answered), []string{"3000 private http://box.tail0.ts.net:3000/", "4000 public https://box.tail0.ts.net/"}) {
		t.Fatalf("off: %q, https %v, %v", shared(answered), answered.HTTPS, err)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"3000 http://127.0.0.1:3000 http", "443 http://127.0.0.1:4000 funnel"}) {
		t.Errorf("the tailnet serves %q", got)
	}
	if got := shared(share(t, p, machine, "5000", contract.Private)); !slices.Contains(got, "5000 private http://box.tail0.ts.net:5000/") {
		t.Errorf("a share made while off: %q", got)
	}
	ran := len(machine.Ran)
	if _, err := p.HTTPS(ctx, machine, contract.HTTPSInput{State: "off"}); err != nil || len(machine.Ran) != ran {
		t.Errorf("off again ran %q, %v", machine.Ran[ran:], err)
	}
	if _, err := p.Unshare(ctx, machine, contract.PortInput{Port: "5000"}); err != nil {
		t.Fatal(err)
	}
	answered, err = p.HTTPS(ctx, machine, contract.HTTPSInput{State: "on"})
	if err != nil || !answered.HTTPS || !slices.Equal(shared(answered), []string{"3000 private https://box.tail0.ts.net:3000/", "4000 public https://box.tail0.ts.net/"}) {
		t.Errorf("on: %q, %v", shared(answered), err)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"3000 http://127.0.0.1:3000", "443 http://127.0.0.1:4000 funnel"}) {
		t.Errorf("the tailnet serves %q", got)
	}
	if _, err := p.HTTPS(ctx, machine, contract.HTTPSInput{State: "maybe"}); err == nil || err.Error() != "ports.unknown-scheme: maybe" {
		t.Errorf("a word of no scheme: %v", err)
	}
}

// invariant: a private share whose old entry the tailnet does not take back keeps its scheme, and the switch says so.
func TestHTTPSOffKeepsAShareWhoseEntryCannotBeTakenBack(t *testing.T) {
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	share(t, p, machine, "3000", contract.Private)
	machine.down["tailscale serve --https 3000 off"] = true
	if _, err := p.HTTPS(ctx, machine, contract.HTTPSInput{State: "off"}); err == nil || err.Error() != "ports.still-shared: box: 3000, still reached by private" {
		t.Errorf("got %v", err)
	}
	if got := tailnet(t, machine); !slices.Equal(got, []string{"3000 http://127.0.0.1:3000"}) {
		t.Errorf("the tailnet serves %q", got)
	}
	if listed, _ := p.List(ctx, machine, contract.ListInput{}); !slices.Equal(shared(listed), []string{"3000 private https://box.tail0.ts.net:3000/"}) {
		t.Errorf("listed %q", shared(listed))
	}
}

// invariant: the beat asks nothing of a machine that shares nothing beyond itself.
func TestABeatAsksNothingOfAMachineThatSharesNothingBeyondItself(t *testing.T) {
	p, machine := application.New(), signedIn(nil)
	share(t, p, machine, "3000", contract.Local)
	if err := p.Tick(context.Background(), machine, time.Time{}); err != nil || len(machine.Ran) != 0 {
		t.Errorf("ran %q, %v", machine.Ran, err)
	}
}

// invariant: a port declared public is listed with its route and its link, replaced by a new declaration of it, and
// taken back by name; a route of no name and a port never declared are refused.
func TestAPortDeclaredPublicIsListedUntilTakenBack(t *testing.T) {
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	if _, err := p.Declare(ctx, machine, contract.DeclareInput{Port: "8080", Via: "lan"}); err != nil {
		t.Fatal(err)
	}
	listed, err := p.Declare(ctx, machine, contract.DeclareInput{Port: "8080", Via: "cloudflare-tunnel", URL: "https://example.com"})
	if err != nil || !slices.Equal(listed.Declared, []contract.Declared{{Port: 8080, Via: "cloudflare-tunnel", URL: "https://example.com"}}) {
		t.Errorf("declared %+v, %v", listed.Declared, err)
	}
	if _, err := p.Declare(ctx, machine, contract.DeclareInput{Port: "8080", Via: "carrier-pigeon"}); err == nil || err.Error() != "ports.unknown-route: carrier-pigeon" {
		t.Errorf("a route of no name: %v", err)
	}
	if listed, err := p.Undeclare(ctx, machine, contract.PortInput{Port: "8080"}); err != nil || len(listed.Declared) != 0 {
		t.Errorf("undeclared %+v, %v", listed, err)
	}
	if _, err := p.Undeclare(ctx, machine, contract.PortInput{Port: "8080"}); err == nil || err.Error() != "ports.not-declared: box: 8080" {
		t.Errorf("twice: %v", err)
	}
	if _, err := p.Unshare(ctx, machine, contract.PortInput{Port: "8080"}); err == nil || err.Error() != "ports.not-shared: box: 8080" {
		t.Errorf("an unshare of nothing: %v", err)
	}
	if len(machine.Ran) != 0 {
		t.Errorf("a declaration ran %q", machine.Ran)
	}
}

// invariant: the ports of the released product are its own: in a home seeded with its whole tree, its leases among
// them, every call and the beat run on its machine, and every file is the same bytes with the same mode, and no
// command named a path of it.
func TestTheReleasedTreeAndItsPortRecordsAreUntouched(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	for name, content := range released.Tree {
		at := filepath.Join(home, name)
		if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	seen := snapshot(t, home)
	ctx, p, machine := context.Background(), application.New(), signedIn(nil)
	share(t, p, machine, "3000", contract.Public)
	share(t, p, machine, "4000", contract.Private)
	share(t, p, machine, "4000", contract.Local)
	machine.down["tailscale funnel --https 443 off"] = true
	_, _ = p.Unshare(ctx, machine, contract.PortInput{Port: "3000"})
	delete(machine.down, "tailscale funnel --https 443 off")
	_, _ = p.Declare(ctx, machine, contract.DeclareInput{Port: "8080", Via: "lan"})
	_, _ = p.Undeclare(ctx, machine, contract.PortInput{Port: "8080"})
	_, _ = p.List(ctx, machine, contract.ListInput{})
	if err := p.Tick(ctx, machine, time.Time{}); err != nil {
		t.Fatal(err)
	}
	if after := snapshot(t, home); !maps.Equal(seen, after) {
		t.Errorf("the released tree changed:\n%q\n%q", seen, after)
	}
	for _, ran := range machine.Ran {
		if strings.Contains(ran, released.Leaf) || strings.Contains(ran, home) {
			t.Errorf("a command named the released tree: %s", ran)
		}
	}
	if len(seen) != len(released.Tree) {
		t.Errorf("seeded %d files of %d", len(seen), len(released.Tree))
	}
}

// invariant: on a machine the released Spwn still holds, whose table of Tailscale it shares, a share to any audience,
// an unshare and a switch of scheme are refused before anything runs, by the core's refusal of a call that acts on a
// machine the released Spwn holds, or, for a call that does not say it acts, in the sentence that the ports are still
// run by the released Spwn: Tailscale is asked nothing, no `serve` nor `funnel`, and a beat asks nothing either, even of a
// share served beyond the machine that its table still holds.
func TestThePortsOfAMachineTheReleasedSpwnHoldsAreNeverServedFromHere(t *testing.T) {
	p, machine := application.New(), signedIn(nil)
	share(t, p, machine, "4000", contract.Private)
	machine.Ran = nil
	machine.Releasing("com.example.released.")
	for _, args := range [][]string{
		{"share", "--on", "box", "3000"},
		{"share", "--on", "box", "3000", "--to", "public", "--confirm", "public"},
		{"share", "--on", "box", "3000", "--to", "local"},
		{"unshare", "--on", "box", "3000"},
		{"https", "--on", "box", "off"},
		{"https", "--on", "box", "on"},
	} {
		exit, answered, refused := machine.Command(append([]string{"ports"}, args...)...)
		if exit != 2 || answered != "" || (refused != "ports.released: box" && refused != "extension.released: ports."+args[0]) {
			t.Errorf("%s: exit %d, answered %q, refused %q", strings.Join(args, " "), exit, answered, refused)
		}
	}
	if err := p.Tick(context.Background(), machine, time.Time{}); err != nil {
		t.Fatal(err)
	}
	if len(machine.Ran) != 0 {
		t.Errorf("ran %q on a machine the released Spwn holds", machine.Ran)
	}
	if contract.Released.When != "the ports this machine shares are still run by the released Spwn" {
		t.Errorf("the refusal says %q", contract.Released.When)
	}
}

// value: every file under the root, by its path there, as its mode and its bytes.
func snapshot(t *testing.T, root string) map[string]string {
	t.Helper()
	files := map[string]string{}
	err := filepath.WalkDir(root, func(at string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		read, err := os.ReadFile(at)
		files[strings.TrimPrefix(at, root+"/")] = info.Mode().String() + " " + string(read)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return files
}

// invariant: the overview's line says how many ports are shared and how many of them the internet reaches.
func TestTheBriefCountsTheSharesAndThePublicOnes(t *testing.T) {
	p, machine := application.New(), signedIn(nil)
	if line, _ := p.Brief(context.Background(), machine); line != "Nothing shared" {
		t.Errorf("got %q", line)
	}
	share(t, p, machine, "3000", contract.Public)
	share(t, p, machine, "4000", contract.Private)
	if line, _ := p.Brief(context.Background(), machine); line != "2 shared · 1 public" {
		t.Errorf("got %q", line)
	}
}
