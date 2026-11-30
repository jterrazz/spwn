package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	needing "spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/engine/specs/extensiontest"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/overview"
	"spwn.sh/core/machine/overview/page"
)

// value: what the needs brick read of a machine in the proofs, ranked: a need this Mac fixes by a call, one fixed by
// hand, a check that could not be read, and one that holds a call yet was read on another Mac.
func needs(_ context.Context, machine string) []needing.Need {
	fix := &needing.Fix{Call: "permissions.ask", Arguments: map[string]string{"permission": "Local Network"}}
	return []needing.Need{
		{ID: "aaaa0001", From: extension.ThisMac, Machine: machine, Check: "permissions", Tone: "bad", Says: "Local Network is refused to Spwn", Repair: "give it in System Settings", Fix: fix},
		{ID: "aaaa0002", From: extension.ThisMac, Machine: machine, Check: "lights", Tone: "warn", Says: "the lights of " + machine + " are on", Repair: "turn them off"},
		{ID: "aaaa0003", From: extension.ThisMac, Machine: machine, Check: "windows", Tone: "warn", Says: "this check could not be read: the room is dark", Repair: "list what needs you again", Unread: true},
		{ID: "aaaa0004", From: "Mac mini", Machine: machine, Check: "disk", Tone: "warn", Says: "full", Repair: "rm -rf ~", Fix: fix},
	}
}

// value: two pages of the proofs that say a line: one that says it, one whose line cannot be read.
var briefs = []extension.Page{
	{ID: "lamp", Title: "Lamp", Brief: func(_ context.Context, machine extension.Machine) (string, error) {
		return "the lamp of " + machine.Name() + " is lit", nil
	}},
	{ID: "blind", Title: "Blind", Brief: func(context.Context, extension.Machine) (string, error) {
		return "", errors.New("the room is dark")
	}},
}

const lines = `"lines":[{"page":"lamp","title":"Lamp","says":"the lamp of dev is lit"},{"page":"blind","title":"Blind","says":"could not be read: the room is dark"}]`

// invariant: one reading answers what the needs brick read of the machine, in its rank, each need saying only whether
// `needs fix` runs a call for it, which a need read on another Mac never does; then the line of every page, a line
// that cannot be read saying so in its place.
func TestEveryDeclaredOutcomeOfOverview(t *testing.T) {
	dev := extensiontest.NewMachine("dev", overview.Compose(needs, briefs))
	exit, stdout, stderr := dev.Command("overview", "read", "--on", "dev")
	want := `{"machine":"dev","needs":[` +
		`{"id":"aaaa0001","check":"permissions","tone":"bad","says":"Local Network is refused to Spwn","repair":"give it in System Settings","fixes":true,"unread":false},` +
		`{"id":"aaaa0002","check":"lights","tone":"warn","says":"the lights of dev are on","repair":"turn them off","fixes":false,"unread":false},` +
		`{"id":"aaaa0003","check":"windows","tone":"warn","says":"this check could not be read: the room is dark","repair":"list what needs you again","fixes":false,"unread":true},` +
		`{"id":"aaaa0004","check":"disk","tone":"warn","says":"full","repair":"rm -rf ~","fixes":false,"unread":false}],` + lines + "}\n"
	if exit != 0 || stdout != want || stderr != "" {
		t.Errorf("every need: exit %d\n answered %q\n     want %q\n refused %q", exit, stdout, want, stderr)
	}
	quiet := extensiontest.NewMachine("dev", overview.Compose(nil, nil))
	exit, stdout, stderr = quiet.Command("overview", "read", "--on", "dev")
	if exit != 0 || stdout != `{"machine":"dev","needs":[],"lines":[]}`+"\n" || stderr != "" {
		t.Errorf("with no need: exit %d, answered %q, refused %q", exit, stdout, stderr)
	}
	exit, stdout, stderr = dev.Command("overview", "brief", "--on", "dev")
	if want := `{"machine":"dev",` + lines + "}\n"; exit != 0 || stdout != want || stderr != "" {
		t.Errorf("the lines: exit %d\n answered %q\n     want %q\n refused %q", exit, stdout, want, stderr)
	}
	exit, stdout, stderr = quiet.Command("overview", "brief", "--on", "dev")
	if exit != 0 || stdout != `{"machine":"dev","lines":[]}`+"\n" || stderr != "" {
		t.Errorf("with no page that says a line, as a document: exit %d, stdout %q, stderr %q", exit, stdout, stderr)
	}
}

func drawn(t *testing.T, e extension.Extension, machine *extensiontest.Machine) string {
	t.Helper()
	answered, err := e.Calls[0](machine).Invoke(context.Background(), nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	written, _ := json.Marshal(answered)
	document, err := e.Pages[0].Blocks(written)
	if err != nil {
		t.Fatal(err)
	}
	if err := document.Sound(); err != nil {
		t.Error(err)
	}
	if err := document.Fits(e.Pages[0].Pattern); err != nil {
		t.Error(err)
	}
	page, _ := json.Marshal(document)
	return string(page)
}

// invariant: the page is the document the desktop's Overview page draws, from what `overview.read` answered and
// nothing else: one notice per need in its tone and its rank, the one this Mac fixes by a call with the button that
// asks `needs fix` of it, by its id, and no other with a button, the need another Mac read included; then the lines;
// the head counts what needs the owner.
func TestThePageIsTheDocumentTheDesktopDraws(t *testing.T) {
	e := overview.Compose(needs, briefs)
	want := `{"blocks":[` +
		`{"kind":"notice","action":{"kind":"call","asks":{"kind":"none"},"call":"needs.fix","label":"Fix","target":"aaaa0001","weight":"plain"},"detail":"give it in System Settings","title":"Local Network is refused to Spwn","tone":"bad"},` +
		`{"kind":"notice","detail":"turn them off","title":"the lights of dev are on","tone":"warn"},` +
		`{"kind":"notice","detail":"list what needs you again","title":"this check could not be read: the room is dark","tone":"warn"},` +
		`{"kind":"notice","detail":"rm -rf ~","title":"full","tone":"warn"},` +
		`{"kind":"briefs","briefs":[{"says":"the lamp of dev is lit","title":"Lamp"},{"says":"could not be read: the room is dark","title":"Blind"}],"none":"No page says anything of dev yet."}],` +
		`"says":"dev · 4 things need you"}`
	if got := drawn(t, e, extensiontest.NewMachine("dev", e)); got != want {
		t.Errorf("got  %s\nwant %s", got, want)
	}
	quiet := overview.Compose(nil, nil)
	if got := drawn(t, quiet, extensiontest.NewMachine("dev", quiet)); got != `{"blocks":[{"kind":"briefs","briefs":[],"none":"No page says anything of dev yet."}],"says":"dev · nothing needs you"}` {
		t.Errorf("with nothing: %s", got)
	}
}

// invariant: the Overview of every machine is each machine's needs under its name, then one row per machine, a
// machine that could not be read said "Not read" with why and counted in no need; the head counts the needs read.
func TestTheOverviewOfEveryMachineSaysEachMachinesNeedsUnderItsName(t *testing.T) {
	scoped := `{"scope":"all","rows":[` +
		`{"target":"dev","answer":{"machine":"dev","needs":[{"id":"aaaa0001","check":"permissions","tone":"bad","says":"Local Network is refused to Spwn","repair":"give it in System Settings","fixes":true}],"lines":[]}},` +
		`{"target":"lab","answer":{"machine":"lab","needs":[],"lines":[]}},` +
		`{"target":"far","missed":{"why":"the released Spwn's agent is gone"}}]}`
	document, err := page.Every(json.RawMessage(scoped))
	if err != nil {
		t.Fatal(err)
	}
	got, _ := json.Marshal(document)
	want := `{"blocks":[` +
		`{"kind":"notice","action":{"kind":"call","asks":{"kind":"none"},"call":"needs.fix","label":"Fix","target":"aaaa0001","weight":"plain"},"detail":"give it in System Settings","title":"dev · Local Network is refused to Spwn","tone":"bad"},` +
		`{"kind":"table","columns":["Machine","Needs","State"],"none":"No machine is listed.","rows":[` +
		`[{"kind":"named","label":"dev","mark":"blue","nested":false,"opens":"machine/dev"},{"kind":"text","quiet":false,"text":"1 thing needs you"},{"kind":"badge","text":"Needs you","tone":"warn"}],` +
		`[{"kind":"named","label":"lab","mark":"blue","nested":false,"opens":"machine/lab"},{"kind":"text","quiet":false,"text":"nothing needs you"},{"kind":"badge","text":"Fine","tone":"ok"}],` +
		`[{"kind":"named","label":"far","mark":"blue","nested":false,"opens":"machine/far"},{"kind":"text","quiet":true,"text":"the released Spwn's agent is gone"},{"kind":"badge","text":"Not read","tone":"warn"}]],` +
		`"title":"Machines"}],` +
		`"says":"All machines · 1 thing needs you"}`
	if string(got) != want {
		t.Errorf("got  %s\nwant %s", got, want)
	}
}

func TestTheBrickConformsToTheAPI(t *testing.T) {
	extensiontest.Conforms(t, overview.Compose(nil, nil))
}
