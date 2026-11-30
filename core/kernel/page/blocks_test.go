package page_test

import (
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/core/kernel/page"
)

// invariant: each of the eleven blocks is written with its kind first and its lists never null, a document that holds
// one of each is sound, and the kinds written are the list the brick declares.
func TestEveryBlockIsWrittenUnderItsKind(t *testing.T) {
	aside := page.Text{Quiet: true, Text: "3 of 5"}
	blocks := []page.Block{
		page.Notice{Title: "Welcome", Tone: page.Plain},
		page.Tiles{},
		page.Briefs{None: "Nothing to say."},
		page.Table{Title: "Machines", None: "No machine.", Columns: []string{"Name"}, Aside: aside},
		page.Cards{Title: "Agents", Aside: page.Badge{Text: "new", Tone: page.New}, Cards: []page.Card{{
			Label: "ada", Mark: "a1", Line: "at work", Badge: &page.Stamp{Text: "busy", Tone: page.Busy},
			Preview: page.Rest{At: "2026-11-29T10:00:00Z", Says: "asleep", State: "stopped"},
			Figures: []page.Figure{{Title: "Tasks", Reads: page.Said{Words: "none"}}},
		}}},
		page.Code{Title: "Machinefile", Lines: []page.Written{{Change: page.LineAdded, Text: "greeting: hello"}}},
		page.Holds{Title: "Made of", Rows: []page.Held{{Label: "Skills", Parts: []page.Part{page.Chip{Label: "review", Mark: "r1"}, page.Word{Text: "and"}}}}},
		page.Words{Title: "About", Text: "It keeps the notes."},
		page.Browser{None: "No file.", Sought: page.Sought{Label: "Search"}, Rows: []page.Twig{{ID: "notes", Label: "Notes", Deep: 0}}, Beside: page.Panel{Label: "Notes", Mark: "n1", Says: "A file."}},
		page.Facts{Title: "Facts", Facts: []page.Fact{{Label: "Since", Value: page.Instant{At: "2026-11-29T10:00:00Z"}}}},
		page.Split{Main: []page.Block{page.Words{Title: "Left", Text: "It."}}},
	}
	document := page.Document{Says: "It.", Blocks: blocks, Tabs: &page.Pick{Picked: "all", Options: []page.Option{{ID: "all", Label: "All"}}}}
	if err := document.Sound(); err != nil {
		t.Fatal(err)
	}
	written, err := json.Marshal(document)
	if err != nil {
		t.Fatal(err)
	}
	var read struct {
		Blocks []struct {
			Kind string `json:"kind"`
		} `json:"blocks"`
	}
	if err := json.Unmarshal(written, &read); err != nil {
		t.Fatal(err)
	}
	var kinds []string
	for _, block := range read.Blocks {
		kinds = append(kinds, block.Kind)
	}
	if !slices.Equal(kinds, page.Kinds) {
		t.Errorf("the kinds written are %v, want %v", kinds, page.Kinds)
	}
	split, _ := json.Marshal(page.Split{})
	browser, _ := json.Marshal(page.Browser{})
	if string(split) != `{"kind":"split","main":[],"side":[]}` {
		t.Errorf("an empty split is written %s", split)
	}
	if want := `{"kind":"browser","beside":{"actions":[],"blocks":[],"label":"","mark":"","says":""},"none":"","rows":[],"sought":{"label":"","text":""}}`; string(browser) != want {
		t.Errorf("an empty tree is written %s, want %s", browser, want)
	}
}

// invariant: an action says what its call asks of the owner by one word, and a name typed says which input is typed;
// a block refuses what its closed lists do not hold.
func TestWhatABlockDoesNotHoldIsRefused(t *testing.T) {
	asked, _ := json.Marshal(page.Ask{Call: "example.free", Label: "Free", Weight: "danger", Asks: page.Asks{Kind: page.AsksName, Input: "machine"}})
	if want := `{"kind":"call","asks":{"kind":"name","input":"machine"},"call":"example.free","label":"Free","weight":"danger"}`; string(asked) != want {
		t.Errorf("an action is written %s, want %s", asked, want)
	}
	silent, _ := json.Marshal(page.Ask{Call: "example.read", Label: "Read", Weight: "plain"})
	if want := `{"kind":"call","asks":{"kind":"none"},"call":"example.read","label":"Read","weight":"plain"}`; string(silent) != want {
		t.Errorf("an action that asks nothing is written %s, want %s", silent, want)
	}
	for want, block := range map[string]page.Block{
		`block 1: a line of "File" is "removed", which is none of [added changed plain]`: page.Code{Title: "File", Lines: []page.Written{{Change: "removed"}}},
		"block 1: an aside is a meter: it is a badge or text":                            page.Words{Title: "About", Text: "It.", Aside: page.Meter{}},
		"block 1: a row of a tree has no id, no label, or is deeper than a file":         page.Browser{None: "None.", Sought: page.Sought{Label: "Search"}, Rows: []page.Twig{{ID: "a", Label: "A", Deep: 3}}},
		"block 1: a paragraph has no title or no words":                                  page.Split{Side: []page.Block{page.Words{}}},
	} {
		if err := (page.Document{Says: "It.", Blocks: []page.Block{block}}).Sound(); err == nil || err.Error() != want {
			t.Errorf("it says %v, want %s", err, want)
		}
	}
	unnamed := page.Document{Says: "It.", Actions: []page.Button{page.Ask{Call: "example.free", Label: "Free", Weight: "danger", Asks: page.Asks{Kind: page.AsksName}}}}
	if err := unnamed.Sound(); err == nil || err.Error() != "an action asks for a name typed, and does not say which input of its call is typed" {
		t.Errorf("a name typed with no input: it says %v", err)
	}
}
