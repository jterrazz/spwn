package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"spwn.sh/core/engine/navigation"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/page"
)

var asleep = failure.Mode{Code: "disk.asleep", Type: failure.Failed, When: "the machine is asleep", Repair: "wake it"}

// value: what a proof hands the brick: a page of blocks of the Machine space, a page of code of the core, a page of
// blocks of the Agent space, a page of code of the Machine space given after the one it is listed before, and two
// machines, one of which refuses.
func given(machines func(context.Context) ([]string, error)) navigation.Given {
	disk := func(_ context.Context, machine, _ string) (page.Document, error) {
		switch machine {
		case "lab":
			return page.Document{}, asleep.Of(machine)
		case "odd":
			return page.Document{}, errors.New("block 1 is a tiles, which the pattern table does not hold")
		}
		return page.Document{Says: "The disk of " + machine + "."}, nil
	}
	return navigation.Given{Machines: machines, Pages: []navigation.Page{
		{ID: "disk", Title: "Disk", Icon: "database", Order: 2, Space: "machine", Read: disk},
		{ID: "overview", Title: "Overview", Icon: "grid", Order: 1},
		{ID: "team", Title: "Team", Icon: "server", Order: 1, Space: "agent", Read: disk},
		{ID: "lamp", Title: "Lamp", Icon: "arrows", Order: 1, Space: "machine"},
	}}
}

func two(context.Context) ([]string, error) { return []string{"dev", "lab"}, nil }

func asked(t *testing.T, handlers []call.Handler, name, input string) (string, error) {
	t.Helper()
	for _, handler := range handlers {
		if handler.Meta().Name != name {
			continue
		}
		answer, err := handler.Invoke(context.Background(), json.RawMessage(input), nil)
		if err != nil {
			return "", err
		}
		written, err := json.Marshal(answer)
		if err != nil {
			t.Fatal(err)
		}
		return string(written), nil
	}
	t.Fatalf("no call %s", name)
	return "", nil
}

// invariant: the tree is built from what the parts gave: a machine is an entry of the Machine space and a place of
// its own, whose groups are the pages given, the core's before the Machine space's and each other space under its
// title, each named under the machine, marked by the icon of its page and listed by its order.
func TestTheTreeIsBuiltFromWhatThePartsGave(t *testing.T) {
	tree, err := asked(t, navigation.Compose(given(func(context.Context) ([]string, error) { return []string{"dev"}, nil })), "navigation.read", "")
	want := `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}],"title":"Machines"}],"os":[],` +
		`"places":[{"back":{"label":"Machines","page":"machine/overview"},"entry":{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"},"groups":[` +
		`{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/dev/overview"},{"label":"Lamp","mark":"arrows","nested":false,"page":"machine/dev/lamp"},{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]},` +
		`{"entries":[{"label":"Team","mark":"server","nested":false,"page":"machine/dev/team"}],"title":"Agent"}]}],"waiting":{"inbox":0,"settings":0}}`
	if err != nil || tree != want {
		t.Errorf("the tree is\n%s\nwant\n%s\n(%v)", tree, want, err)
	}
}

// invariant: a machine that needs its owner says how many things beside its entry, urgent, in the Machine space and
// in its place alike; it is an entry of the inbox, which opens its place; and what waits is the sum of what each
// machine needs. A machine that needs nothing says no count and is no entry of the inbox.
func TestAMachineThatNeedsItsOwnerSaysHowManyThings(t *testing.T) {
	counted := given(two)
	counted.Pages = counted.Pages[:1]
	counted.Needs = func(_ context.Context, machine string) int {
		if machine == "lab" {
			return 2
		}
		return 0
	}
	tree, err := asked(t, navigation.Compose(counted), "navigation.read", "")
	lab := `{"label":"lab","mark":"machine","nested":false,"note":{"amount":{"unit":"count","value":2},"urgent":true},"page":"machine/lab"}`
	dev := `{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}`
	want := `{"agent":[],"inbox":{"needs":[` + lab + `],"waits":[]},"machine":[{"entries":[` + dev + `,` + lab + `],"title":"Machines"}],"os":[],"places":[` +
		`{"back":{"label":"Machines","page":"machine/overview"},"entry":` + dev + `,"groups":[{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]}]},` +
		`{"back":{"label":"Machines","page":"machine/overview"},"entry":` + lab + `,"groups":[{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/lab/disk"}]}]}],` +
		`"waiting":{"inbox":2,"settings":0}}`
	if err != nil || tree != want {
		t.Errorf("the tree is\n%s\nwant\n%s\n(%v)", tree, want, err)
	}
}

// invariant: the tree never waits on machines that could not be listed: their group says why and lists nothing, and
// the list of the pages, which names none without them, fails by its declared code.
func TestMachinesThatAreNotListedAreAGroupThatSaysWhy(t *testing.T) {
	handlers := navigation.Compose(given(func(context.Context) ([]string, error) { return nil, asleep.Of("the host") }))
	tree, err := asked(t, handlers, "navigation.read", "")
	if want := `{"agent":[],"machine":[{"entries":[],"title":"Machines","unread":{"why":"the machine is asleep"}}],"os":[]}`; err != nil || tree != want {
		t.Errorf("the tree is\n%s\nwant\n%s\n(%v)", tree, want, err)
	}
	if _, err := asked(t, handlers, "pages.list", ""); err == nil || failure.From(err).Mode.Code != "navigation.fleet-unread" {
		t.Errorf("the list of the pages with no machine listed: it says %v", err)
	}
	if tree, err := asked(t, navigation.Compose(given(nil)), "navigation.read", ""); err != nil || tree != `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[],"title":"Machines"}],"os":[],"waiting":{"inbox":0,"settings":0}}` {
		t.Errorf("the tree with no machine given: %s (%v)", tree, err)
	}
}

// invariant: the page of an outline is an entry of the tree of its space, under Extensions and by its order, and of no
// machine's place; nothing reads it yet, so it is no page of the list and its name reads absent.
func TestThePageOfAnOutlineIsAnEntryOfItsSpaceAlone(t *testing.T) {
	outlined := given(func(context.Context) ([]string, error) { return []string{"dev"}, nil })
	outlined.Pages = append(outlined.Pages[:1],
		navigation.Page{ID: "atlas", Title: "Atlas", Icon: "shapes", Order: 2, Space: "os", Outline: true},
		navigation.Page{ID: "ledger", Title: "Ledger", Icon: "checklist", Order: 1, Space: "os", Outline: true},
	)
	handlers := navigation.Compose(outlined)
	tree, err := asked(t, handlers, "navigation.read", "")
	dev := `{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}`
	want := `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[` + dev + `],"title":"Machines"}],` +
		`"os":[{"entries":[{"label":"Ledger","mark":"checklist","nested":false,"page":"os/ledger"},{"label":"Atlas","mark":"shapes","nested":false,"page":"os/atlas"}],"title":"Extensions"}],` +
		`"places":[{"back":{"label":"Machines","page":"machine/overview"},"entry":` + dev + `,"groups":[{"entries":[{"label":"Disk","mark":"database","nested":false,"page":"machine/dev/disk"}]}]}],` +
		`"waiting":{"inbox":0,"settings":0}}`
	if err != nil || tree != want {
		t.Errorf("the tree is\n%s\nwant\n%s\n(%v)", tree, want, err)
	}
	if listed, err := asked(t, handlers, "pages.list", ""); err != nil || strings.Contains(listed, "ledger") {
		t.Errorf("the list of the pages names an outline's: %s (%v)", listed, err)
	}
	for _, name := range []string{"os/ledger", "machine/dev/ledger"} {
		if read, err := asked(t, handlers, "pages.read", `{"page":"`+name+`"}`); err != nil || read != `{"state":"absent"}` {
			t.Errorf("the read of %s is %s (%v)", name, read, err)
		}
	}
}

// invariant: a page is listed when it can be read, under the name the tree gives it, and a read always answers a
// state: the document; the code and the sentence of a part that refused; absent for a page of code and for a name
// this build did not write. Only a document that is not sound fails the call.
func TestAPageIsReadByTheNameItsEntryOpens(t *testing.T) {
	handlers := navigation.Compose(given(two))
	listed, err := asked(t, handlers, "pages.list", "")
	if want := `{"pages":[{"page":"machine/dev/disk","title":"Disk"},{"page":"machine/dev/team","title":"Team"},{"page":"machine/lab/disk","title":"Disk"},{"page":"machine/lab/team","title":"Team"}]}`; err != nil || listed != want {
		t.Errorf("the pages are\n%s\nwant\n%s\n(%v)", listed, want, err)
	}
	for name, want := range map[string]string{
		"machine/dev/disk":     `{"document":{"blocks":[],"says":"The disk of dev."},"kept":false,"state":"read"}`,
		"machine/lab/disk":     `{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}`,
		"machine/dev/overview": `{"state":"absent"}`,
		"machine/dev/moon":     `{"state":"absent"}`,
		"agent/dev/disk":       `{"state":"absent"}`,
	} {
		if read, err := asked(t, handlers, "pages.read", `{"page":"`+name+`"}`); err != nil || read != want {
			t.Errorf("%s is read as\n%s\nwant\n%s\n(%v)", name, read, want, err)
		}
	}
	if _, err := asked(t, handlers, "pages.read", `{"page":"machine/odd/disk"}`); err == nil || failure.From(err).Mode.Code != "navigation.unsound" {
		t.Errorf("a document that is not sound: it says %v", err)
	}
}

// invariant: the place of a machine is a page, listed before the pages under it and read under the name its entry
// opens, for a machine that is there alone; a refusal of the space that reads it is the answer `unread`, and a build
// whose spaces give no place lists none and reads it absent.
func TestThePlaceOfAMachineIsReadUnderTheNameItsEntryOpens(t *testing.T) {
	placed := given(two)
	placed.Place = func(_ context.Context, machine string) (page.Document, error) {
		if machine == "lab" {
			return page.Document{}, asleep.Of(machine)
		}
		return page.Document{Says: machine + " is stopped."}, nil
	}
	handlers := navigation.Compose(placed)
	listed, err := asked(t, handlers, "pages.list", "")
	if want := `{"pages":[{"page":"machine/dev","title":"dev"},{"page":"machine/dev/disk","title":"Disk"},{"page":"machine/dev/team","title":"Team"},{"page":"machine/lab","title":"lab"},{"page":"machine/lab/disk","title":"Disk"},{"page":"machine/lab/team","title":"Team"}]}`; err != nil || listed != want {
		t.Errorf("the pages are\n%s\nwant\n%s\n(%v)", listed, want, err)
	}
	for name, want := range map[string]string{
		"machine/dev":  `{"document":{"blocks":[],"says":"dev is stopped."},"kept":false,"state":"read"}`,
		"machine/lab":  `{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}`,
		"machine/moon": `{"state":"absent"}`,
		"agent/dev":    `{"state":"absent"}`,
	} {
		if read, err := asked(t, handlers, "pages.read", `{"page":"`+name+`"}`); err != nil || read != want {
			t.Errorf("%s is read as\n%s\nwant\n%s\n(%v)", name, read, want, err)
		}
	}
	if read, err := asked(t, navigation.Compose(given(two)), "pages.read", `{"page":"machine/dev"}`); err != nil || read != `{"state":"absent"}` {
		t.Errorf("a place no space gives is read as %s (%v)", read, err)
	}
}

// value: a page of the Machine space read over every machine, which says the scope, the span and the machines it was
// handed, and the machine where its part is off.
func fleet(machines func(context.Context) ([]string, error)) navigation.Given {
	load := func(_ context.Context, scoped []string, scope, span string) (page.Document, error) {
		return page.Document{Says: scope + " " + span + " " + strings.Join(scoped, ",")}, nil
	}
	one := func(_ context.Context, machine, span string) (page.Document, error) {
		return page.Document{Says: machine + " " + span}, nil
	}
	off := func(_ context.Context, machine string) bool { return machine != "off" }
	return navigation.Given{Machines: machines, Pages: []navigation.Page{
		{ID: "load", Title: "Load", Icon: "pulse", Order: 1, Space: "machine", Read: one, Every: load, On: off},
	}}
}

// invariant: a page read over every machine is listed once, in the tree of its space under its own group after the
// machines, and in the list before the pages of each machine; it is read over every machine where its part is on, or
// over the one machine its scope names, under the span asked, and the read of one machine still takes the span.
func TestAPageOfEveryMachineIsReadOverItsScope(t *testing.T) {
	handlers := navigation.Compose(fleet(func(context.Context) ([]string, error) { return []string{"dev", "off", "lab"}, nil }))
	tree, err := asked(t, handlers, "navigation.read", "")
	group := `{"entries":[{"label":"Load","mark":"pulse","nested":false,"page":"machine/load"}],"title":"Extensions"}`
	if err != nil || !strings.Contains(tree, `"title":"Machines"},`+group+`],"os":[]`) {
		t.Errorf("the tree is\n%s\nwant the group %s after the machines (%v)", tree, group, err)
	}
	listed, err := asked(t, handlers, "pages.list", "")
	if want := `{"pages":[{"page":"machine/load","title":"Load"},{"page":"machine/dev/load","title":"Load"},{"page":"machine/lab/load","title":"Load"}]}`; err != nil || listed != want {
		t.Errorf("the pages are\n%s\nwant\n%s\n(%v)", listed, want, err)
	}
	for input, want := range map[string]string{
		`{"page":"machine/load","span":"1h"}`:      `{"document":{"blocks":[],"says":"all 1h dev,lab"},"kept":false,"state":"read"}`,
		`{"page":"machine/load","scope":"lab"}`:    `{"document":{"blocks":[],"says":"lab  lab"},"kept":false,"state":"read"}`,
		`{"page":"machine/load","scope":"off"}`:    `{"document":{"blocks":[],"says":"all  dev,lab"},"kept":false,"state":"read"}`,
		`{"page":"machine/dev/load","span":"24h"}`: `{"document":{"blocks":[],"says":"dev 24h"},"kept":false,"state":"read"}`,
		`{"page":"machine/moon"}`:                  `{"state":"absent"}`,
		`{"page":"agent/load"}`:                    `{"state":"absent"}`,
	} {
		if read, err := asked(t, handlers, "pages.read", input); err != nil || read != want {
			t.Errorf("%s is read as\n%s\nwant\n%s\n(%v)", input, read, want, err)
		}
	}
	unlisted := navigation.Compose(fleet(func(context.Context) ([]string, error) { return nil, asleep.Of("the host") }))
	if read, err := asked(t, unlisted, "pages.read", `{"page":"machine/load"}`); err != nil || read != `{"marked":"navigation.fleet-unread","why":"the machines could not be listed, so no page of a machine could be named","state":"unread"}` {
		t.Errorf("a page of every machine with no machine listed is read as %s (%v)", read, err)
	}
}

// value: the pages of the Agent and OS spaces a proof hands the brick: two lists of Agent in one group, given out of
// their order, one of which its brick refuses; a list of OS its brick does not answer yet; and an outline of Agent.
func spaces(machines func(context.Context) ([]string, error)) navigation.Given {
	crew := func(context.Context) (page.Document, error) { return page.Document{Says: "2 crew"}, nil }
	desks := func(context.Context) (page.Document, error) { return page.Document{}, asleep.Of("the desks") }
	return navigation.Given{Machines: machines, Pages: []navigation.Page{
		{ID: "desks", Title: "Desks", Icon: "box", Order: 2, Space: "agent", Group: "Crew", Whole: desks},
		{ID: "crew", Title: "Crew", Icon: "agent", Order: 1, Space: "agent", Group: "Crew", Whole: crew},
		{ID: "runs", Title: "Runs", Icon: "flow", Order: 1, Space: "os", Group: "Work"},
		{ID: "atlas", Title: "Atlas", Icon: "shapes", Order: 3, Space: "agent", Outline: true},
	}}
}

// invariant: a page of a space is an entry of the tree of its space once, under the group its brick named and before
// Extensions, whether the machines were listed or not, and of no machine's place; it is listed once, read once for its
// whole space, a refusal of its brick read `unread`, and one its brick does not answer yet is listed by no list and
// read absent.
func TestAPageOfASpaceIsReadOnceUnderItsGroup(t *testing.T) {
	handlers := navigation.Compose(spaces(func(context.Context) ([]string, error) { return []string{"dev"}, nil }))
	tree, err := asked(t, handlers, "navigation.read", "")
	agent := `"agent":[{"entries":[{"label":"Crew","mark":"agent","nested":false,"page":"agent/crew"},{"label":"Desks","mark":"box","nested":false,"page":"agent/desks"}],"title":"Crew"},` +
		`{"entries":[{"label":"Atlas","mark":"shapes","nested":false,"page":"agent/atlas"}],"title":"Extensions"}]`
	os := `"os":[{"entries":[{"label":"Runs","mark":"flow","nested":false,"page":"os/runs"}],"title":"Work"}]`
	if err != nil || !strings.HasPrefix(tree, "{"+agent+",") || !strings.Contains(tree, os) || strings.Contains(tree, "machine/dev/crew") {
		t.Errorf("the tree is\n%s\nwant\n%s\nand\n%s\n(%v)", tree, agent, os, err)
	}
	unlisted, err := asked(t, navigation.Compose(spaces(func(context.Context) ([]string, error) { return nil, asleep.Of("the host") })), "navigation.read", "")
	if err != nil || !strings.HasPrefix(unlisted, "{"+agent+",") || !strings.Contains(unlisted, os) {
		t.Errorf("the tree with no machine listed is\n%s\n(%v)", unlisted, err)
	}
	listed, err := asked(t, handlers, "pages.list", "")
	if want := `{"pages":[{"page":"agent/desks","title":"Desks"},{"page":"agent/crew","title":"Crew"}]}`; err != nil || listed != want {
		t.Errorf("the pages are\n%s\nwant\n%s\n(%v)", listed, want, err)
	}
	for name, want := range map[string]string{
		"agent/crew":       `{"document":{"blocks":[],"says":"2 crew"},"kept":false,"state":"read"}`,
		"agent/desks":      `{"marked":"disk.asleep","why":"the machine is asleep","state":"unread"}`,
		"os/runs":          `{"state":"absent"}`,
		"os/crew":          `{"state":"absent"}`,
		"machine/dev/crew": `{"state":"absent"}`,
		"agent/atlas":      `{"state":"absent"}`,
	} {
		if read, err := asked(t, handlers, "pages.read", `{"page":"`+name+`"}`); err != nil || read != want {
			t.Errorf("%s is read as\n%s\nwant\n%s\n(%v)", name, read, want, err)
		}
	}
}
