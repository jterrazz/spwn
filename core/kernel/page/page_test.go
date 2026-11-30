package page_test

import (
	"encoding/json"
	"testing"

	"spwn.sh/core/kernel/page"
)

func whole() float64 { return 32 }

// invariant: a page, or a block that lists, says it holds nothing exactly when it lists nothing.
func TestAPageSaysWhenItHoldsNothing(t *testing.T) {
	row := [][]page.Cell{{page.Text{Text: "dev"}}}
	for _, c := range []struct {
		does  string
		empty bool
		want  bool
	}{
		{"a page with no block", page.Document{}.Empty(), true},
		{"a page with a block", page.Document{Blocks: []page.Block{page.Words{Text: "hi"}}}.Empty(), false},
		{"briefs with none", page.Briefs{}.Empty(), true},
		{"briefs with one", page.Briefs{Briefs: []page.Brief{{Title: "Lamp"}}}.Empty(), false},
		{"a table with no row", page.Table{}.Empty(), true},
		{"a table with a row", page.Table{Rows: row}.Empty(), false},
		{"a browser with no row", page.Browser{}.Empty(), true},
		{"a browser with a row", page.Browser{Rows: []page.Twig{{Label: "src"}}}.Empty(), false},
	} {
		if c.empty != c.want {
			t.Errorf("%s: empty %v, want %v", c.does, c.empty, c.want)
		}
	}
}

// invariant: a document is written as the desktop app reads it, key for key: each value of a closed list says its
// kind first, what is absent is left out, and what is false or empty by meaning is written.
func TestADocumentIsWrittenAsItIsRead(t *testing.T) {
	of := whole()
	document := page.Document{
		Says:    "What the disk of each machine holds.",
		Actions: []page.Button{page.Ask{Call: "disk.clean", Label: "Clean", Weight: "primary", Target: "dev", Arguments: map[string]string{"older-than": "30d"}}},
		Span:    &page.Pick{Options: []page.Option{{ID: "day", Label: "Day"}}, Picked: "day"},
		Blocks: []page.Block{
			page.Notice{Title: "Nearly full", Detail: "dev has 2 GB left.", Tone: page.Warn, Action: page.Open{Label: "See it", Page: "machine/disk", Weight: "plain"}},
			page.Tiles{Tiles: []page.Tile{
				{Title: "Used", Line: "normal", Reads: page.Measured{Amount: page.Quantity{Value: 21.4, Unit: page.Gigabytes, Of: &of}}},
				{Title: "Images", Line: "", Reads: page.Said{Words: "not read"}},
			}},
			page.Briefs{None: "Nothing else."},
			page.Table{Title: "Machines", None: "No machine.", Columns: []string{"Name", "Free", "Disk"}, Rows: [][]page.Cell{
				{page.Named{Label: "dev", Mark: "machine"}, page.Text{Text: "2 GB", Quiet: true}, page.Meter{Amount: page.Quantity{Value: 21.4, Unit: page.Gigabytes, Of: &of}, Measure: 1, Whole: true}},
			}},
		},
	}
	if err := document.Sound(); err != nil {
		t.Fatal(err)
	}
	written, err := json.Marshal(document)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"actions":[{"kind":"call","arguments":{"older-than":"30d"},"asks":{"kind":"none"},"call":"disk.clean","label":"Clean","target":"dev","weight":"primary"}],` +
		`"blocks":[` +
		`{"kind":"notice","action":{"kind":"open","label":"See it","page":"machine/disk","weight":"plain"},"detail":"dev has 2 GB left.","title":"Nearly full","tone":"warn"},` +
		`{"kind":"tiles","tiles":[{"line":"normal","reads":{"kind":"amount","amount":{"of":32,"unit":"GB","value":21.4}},"title":"Used"},{"line":"","reads":{"kind":"said","words":"not read"},"title":"Images"}]},` +
		`{"kind":"briefs","briefs":[],"none":"Nothing else."},` +
		`{"kind":"table","columns":["Name","Free","Disk"],"none":"No machine.","rows":[[{"kind":"named","label":"dev","mark":"machine","nested":false},{"kind":"text","quiet":true,"text":"2 GB"},{"kind":"meter","amount":{"of":32,"unit":"GB","value":21.4},"measure":1,"whole":true}]],"title":"Machines"}],` +
		`"says":"What the disk of each machine holds.","span":{"options":[{"id":"day","label":"Day"}],"picked":"day"}}`
	if string(written) != want {
		t.Errorf("the document is written\n%s\nwant\n%s", written, want)
	}
}

// invariant: a document that is not sound is refused before it is sent, each fault in words.
func TestADocumentThatIsNotSoundIsRefused(t *testing.T) {
	table := page.Table{Title: "Machines", None: "No machine.", Columns: []string{"Name", "Free"}}
	for name, c := range map[string]struct {
		document page.Document
		want     string
	}{
		"no sentence":           {page.Document{}, "the page does not say its sentence"},
		"a tone of no list":     {page.Document{Says: "It.", Blocks: []page.Block{page.Notice{Title: "Full", Tone: "red"}}}, "block 1: a notice has no title, or a tone that is none of [bad busy new ok plain warn]"},
		"a row too short":       {page.Document{Says: "It.", Blocks: []page.Block{page.Table{Title: table.Title, None: table.None, Columns: table.Columns, Rows: [][]page.Cell{{page.Text{Text: "dev"}}}}}}, `block 1: row 1 of the table "Machines" holds 1 cells for 2 columns`},
		"a unit of no list":     {page.Document{Says: "It.", Blocks: []page.Block{page.Tiles{Tiles: []page.Tile{{Title: "Used", Reads: page.Measured{Amount: page.Quantity{Unit: "furlongs"}}}}}}}, `block 1: an amount is in the unit "furlongs", which is none of [B cores count days GB h KB MB MB/s min ms percent s TB]`},
		"briefs that say none":  {page.Document{Says: "It.", Blocks: []page.Block{page.Briefs{}}}, "block 1: a line of briefs does not say what it says when it holds none"},
		"an action of no call":  {page.Document{Says: "It.", Actions: []page.Button{page.Ask{Label: "Go", Weight: "plain"}}}, "an action names no call, has no label or has a weight that is none of [danger plain primary]"},
		"a weight of no list":   {page.Document{Says: "It.", Actions: []page.Button{page.Open{Label: "Go", Page: "machine/disk", Weight: "loud"}}}, "an action opens no page, has no label or has a weight that is none of [danger plain primary]"},
		"an empty table silent": {page.Document{Says: "It.", Blocks: []page.Block{page.Table{Title: "Machines", Columns: []string{"Name"}}}}, "block 1: a table has no column, or does not say what it says when it holds no row"},
		"a table of no column":  {page.Document{Says: "It.", Blocks: []page.Block{page.Table{None: "No machine."}}}, "block 1: a table has no column, or does not say what it says when it holds no row"},
		"three next steps": {page.Document{Says: "It.", Actions: []page.Button{
			page.Open{Label: "Disk", Page: "machine/disk", Weight: "plain"},
			page.Open{Label: "Memory", Page: "machine/memory", Weight: "plain"},
			page.Open{Label: "Network", Page: "machine/network", Weight: "plain"},
		}}, "the page offers 3 next steps: a page ends with two at most"},
	} {
		if err := c.document.Sound(); err == nil || err.Error() != c.want {
			t.Errorf("%s: it says %v, want %q", name, err, c.want)
		}
	}
}

// invariant: a table may go untitled, its columns its only head; it still says what it says when it holds no row.
func TestATableWithNoTitleIsSound(t *testing.T) {
	untitled := page.Document{Says: "It.", Blocks: []page.Block{page.Table{None: "No job.", Columns: []string{"Job"}, Rows: [][]page.Cell{{page.Text{Text: "backup-sync"}}}}}}
	if err := untitled.Sound(); err != nil {
		t.Fatal(err)
	}
}
