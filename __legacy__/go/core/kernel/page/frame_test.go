package page_test

import (
	"encoding/json"
	"testing"

	"spwn.sh/core/kernel/page"
)

// invariant: a pattern refuses a block it does not hold, in a sentence: each of the six says what it holds, and a
// word that is no pattern is refused.
func TestAPatternRefusesABlockItDoesNotHold(t *testing.T) {
	table := page.Table{Title: "Machines", None: "No machine.", Columns: []string{"Name"}}
	for name, c := range map[string]struct {
		pattern page.Pattern
		blocks  []page.Block
		want    string
	}{
		"a dashboard with everything": {page.Dashboard, []page.Block{page.Notice{}, page.Tiles{}, page.Briefs{}, table, table}, ""},
		"a table with its notice":     {page.Listing, []page.Block{page.Notice{}, table}, ""},
		"an empty page of any":        {page.Settings, nil, ""},
		"tiles in a table":            {page.Listing, []page.Block{page.Tiles{}}, "block 1 is a tiles, which the pattern table does not hold: it holds [notice table]"},
		"two tables in a table":       {page.Listing, []page.Block{table, table}, "the pattern table holds one table, and the page has 2"},
		"a table in a gallery":        {page.Gallery, []page.Block{table}, "block 1 is a table, which the pattern gallery does not hold: it holds [notice cards]"},
		"no pattern":                  {"wall", nil, `the pattern "wall" is none of [dashboard table object gallery document settings]`},
	} {
		err := page.Document{Says: "It.", Blocks: c.blocks}.Fits(c.pattern)
		if said := ""; err != nil {
			said = err.Error()
			if said != c.want {
				t.Errorf("%s: it says %q, want %q", name, said, c.want)
			}
		} else if c.want != "" {
			t.Errorf("%s: it fits, want %q", name, c.want)
		}
	}
	if len(page.Patterns) != 6 {
		t.Errorf("the patterns are %v: six were accepted", page.Patterns)
	}
	for _, pattern := range page.Patterns {
		if len(pattern.Holds()) == 0 {
			t.Errorf("the pattern %s holds nothing", pattern)
		}
	}
}

// invariant: a navigation is written as the desktop app reads it, key for key: the three spaces always, an empty
// list where there is none, and what is absent left out.
func TestANavigationIsWrittenAsItIsRead(t *testing.T) {
	navigation := page.Navigation{
		Machine: []page.Group{
			{Entries: []page.Entry{{Label: "Overview", Mark: "home", Page: "machine/overview"}, {Label: "dev", Mark: "d1", Nested: true, Page: "machine/dev", Note: &page.Note{Amount: page.Quantity{Unit: page.Count, Value: 2}, Urgent: true}}}},
			{Title: "Extensions", Unread: &page.Unread{Why: "the engine is busy"}},
		},
		Places: []page.Place{{
			Back:   page.Back{Label: "Machines", Page: "machine/overview"},
			Entry:  page.Entry{Label: "dev", Mark: "machine", Page: "machine/dev"},
			Groups: []page.Group{{Entries: []page.Entry{{Label: "Disk", Mark: "page", Page: "machine/dev/disk"}}}},
		}},
		Inbox:   &page.Inbox{Needs: []page.Entry{{Label: "dev", Mark: "machine", Page: "machine/dev"}}},
		Waiting: &page.Waiting{Inbox: 2},
	}
	if err := navigation.Sound(); err != nil {
		t.Fatal(err)
	}
	written, err := json.Marshal(navigation)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"agent":[],"inbox":{"needs":[{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"}],"waits":[]},"machine":[` +
		`{"entries":[{"label":"Overview","mark":"home","nested":false,"page":"machine/overview"},{"label":"dev","mark":"d1","nested":true,"note":{"amount":{"unit":"count","value":2},"urgent":true},"page":"machine/dev"}]},` +
		`{"entries":[],"title":"Extensions","unread":{"why":"the engine is busy"}}],` +
		`"os":[],"places":[{"back":{"label":"Machines","page":"machine/overview"},"entry":{"label":"dev","mark":"machine","nested":false,"page":"machine/dev"},` +
		`"groups":[{"entries":[{"label":"Disk","mark":"page","nested":false,"page":"machine/dev/disk"}]}]}],` +
		`"waiting":{"inbox":2,"settings":0}}`
	if string(written) != want {
		t.Errorf("the navigation is written\n%s\nwant\n%s", written, want)
	}
	unread := page.Navigation{OS: []page.Group{{Unread: &page.Unread{}, Entries: []page.Entry{{Label: "Wiki", Mark: "book", Page: "os/wiki"}}}}}
	if err := unread.Sound(); err == nil || err.Error() != "group 1 of the space os was not read, and lists entries" {
		t.Errorf("a group not read that lists: it says %v", err)
	}
	blank := page.Navigation{Agent: []page.Group{{Entries: []page.Entry{{Label: "Agents", Page: "agent/agents"}}}}}
	if err := blank.Sound(); err == nil || err.Error() != "an entry of group 1 of the space agent has no label, no mark or opens no page" {
		t.Errorf("an entry with no mark: it says %v", err)
	}
	astray := page.Navigation{Places: []page.Place{{
		Back:   page.Back{Label: "Machines", Page: "machine/overview"},
		Entry:  page.Entry{Label: "dev", Mark: "machine", Page: "machine/dev"},
		Groups: []page.Group{{Entries: []page.Entry{{Label: "Disk", Mark: "page", Page: "machine/lab/disk"}}}},
	}}}
	if err := astray.Sound(); err == nil || err.Error() != "the entry machine/lab/disk of the place machine/dev is not named under machine/dev" {
		t.Errorf("a place whose entry is named under another: it says %v", err)
	}
	unopened := page.Navigation{Inbox: &page.Inbox{Waits: []page.Entry{{Label: "dev", Mark: "machine"}}}}
	if err := unopened.Sound(); err == nil || err.Error() != "an entry of the inbox has no label, no mark or opens no page" {
		t.Errorf("an entry of the inbox that opens no page: it says %v", err)
	}
}

// invariant: a reading and an outcome say their state by one word, written as the desktop app reads it.
func TestAReadingAndAnOutcomeSayTheirState(t *testing.T) {
	document := page.Document{Says: "It."}
	for want, value := range map[string]any{
		`{"at":"2026-11-29T10:00:00Z","document":{"blocks":[],"says":"It."},"kept":false,"state":"read"}`: page.Answered{At: "2026-11-29T10:00:00Z", Document: document},
		`{"after":5,"document":{"blocks":[],"says":"It."},"state":"unanswered"}`:                          page.Unanswered{After: 5, Document: &document},
		`{"after":5,"state":"unanswered"}`:                                                                page.Unanswered{After: 5},
		`{"marked":"example.unanswered","why":"the disk could not be read","state":"unread"}`:             page.Refusal{Marked: "example.unanswered", Why: "the disk could not be read"},
		`{"state":"absent"}`:                   page.Absent{},
		`{"state":"loading"}`:                  page.Loading{},
		`{"says":"Freed.","state":"done"}`:     page.Done{Says: "Freed."},
		`{"why":"Not now.","state":"refused"}`: page.Refused{Why: "Not now."},
	} {
		written, err := json.Marshal(value)
		if err != nil || string(written) != want {
			t.Errorf("it is written %s, %v\nwant %s", written, err, want)
		}
	}
}
