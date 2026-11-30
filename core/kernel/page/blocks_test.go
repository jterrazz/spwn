package page_test

import (
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/core/kernel/page"
)

// invariant: each of the fifteen blocks is written with its kind first and its lists never null, a document that
// holds one of each is sound, and the kinds written are the list the brick declares.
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
			Switch:  &page.Switch{On: true, Press: page.Ask{Call: "example.off", Label: "Off", Weight: "plain"}},
		}, {
			Label: "Tokens", Mark: "t1", Line: "colour", Opens: "os/look/tokens",
			Preview: page.Swatches{Colours: []string{"blue", "ok"}, Says: "2 colours"},
		}}},
		page.Code{Title: "Machinefile", Lines: []page.Written{{Change: page.LineAdded, Text: "greeting: hello"}}},
		page.Holds{Title: "Made of", Rows: []page.Held{{Label: "Skills", Parts: []page.Part{page.Chip{Label: "review", Mark: "r1"}, page.Word{Text: "and"}}}}},
		page.Words{Title: "About", Text: "It keeps the notes."},
		page.Browser{None: "No file.", Sought: page.Sought{Label: "Search"}, Rows: []page.Twig{{ID: "notes", Label: "Notes", Deep: 0}}, Beside: page.Panel{Label: "Notes", Mark: "n1", Says: "A file."}},
		page.Facts{Title: "Facts", Facts: []page.Fact{{Label: "Since", Value: page.Instant{At: "2026-11-29T10:00:00Z"}}}},
		page.Split{Main: []page.Block{page.Words{Title: "Left", Text: "It."}}},
		page.Steps{Title: "Setup", Foot: "Each can be changed later.", Steps: []page.Stage{
			{Label: "Welcome", Opens: "guide/welcome", Tone: page.OK},
			{Label: "Network", Opens: "guide/network", Current: true},
		}, On: page.Stepped{Label: "Network", Says: "It reaches the machines.", Detail: "macOS asks once.", Badge: &page.Stamp{Text: "Allowed", Tone: page.OK}, Field: &page.Field{Argument: "name", Label: "Name", Text: "studio"}}},
		page.Form{Title: "Greeting", Aside: page.Badge{Text: "on", Tone: page.OK}, Rows: []page.Setting{
			{Label: "Say it", Detail: "Once a day", Control: page.Choice{Options: []page.Choosing{
				{Action: page.Ask{Call: "example.off", Label: "Off", Weight: "plain"}},
				{Action: page.Ask{Call: "example.say", Label: "1 h", Weight: "plain", Arguments: map[string]string{"for": "1h"}}, Picked: true},
			}}},
			{Label: "Loud", Detail: "Otherwise it whispers", Control: page.Switch{On: true, Press: page.Ask{Call: "example.say", Label: "Loud", Weight: "plain"}}},
		}},
		page.Shares{Parts: []page.Share{{Label: "Notes", Amount: page.Quantity{Unit: page.Gigabytes, Value: 2}}}, Rest: page.Share{Label: "Free", Amount: page.Quantity{Unit: page.Gigabytes, Value: 6}}},
		page.List{Title: "library.spec", Aside: page.Badge{Text: "1 of 2 failing", Tone: page.Bad}, Items: []page.Item{
			{Label: "Given a tree", Tone: page.OK},
			{Label: "Then it shows 4 kinds", Tone: page.Bad, Value: page.Badge{Text: "saw 5", Tone: page.Bad}},
		}},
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
	untitled := page.Document{Says: "It.", Blocks: []page.Block{page.Cards{Cards: []page.Card{{Label: "Tokens", Mark: "t1"}}}}}
	if err := untitled.Sound(); err != nil {
		t.Errorf("cards with no title, which stand with no head, are refused: %v", err)
	}
	split, _ := json.Marshal(page.Split{})
	browser, _ := json.Marshal(page.Browser{})
	if string(split) != `{"kind":"split","main":[],"side":[]}` {
		t.Errorf("an empty split is written %s", split)
	}
	if want := `{"kind":"browser","beside":{"actions":[],"blocks":[],"label":"","mark":"","says":""},"none":"","rows":[],"sought":{"label":"","text":""}}`; string(browser) != want {
		t.Errorf("an empty tree is written %s, want %s", browser, want)
	}
	form, _ := json.Marshal(page.Form{Rows: []page.Setting{{Control: page.Choice{}}}})
	if want := `{"kind":"form","rows":[{"control":{"kind":"choice","options":[]},"detail":"","label":""}],"title":""}`; string(form) != want {
		t.Errorf("a form of an empty choice is written %s, want %s", form, want)
	}
	switched, _ := json.Marshal(page.Card{Label: "Ports", Mark: "arrows", Switch: &page.Switch{On: true, Press: page.Ask{Call: "example.off", Label: "Off", Weight: "plain"}}})
	if want := `{"label":"Ports","line":"","mark":"arrows","nested":false,"switch":{"kind":"switch","on":true,"press":{"kind":"call","asks":{"kind":"none"},"call":"example.off","label":"Off","weight":"plain"}}}`; string(switched) != want {
		t.Errorf("the switch of a card is written %s, want %s, the switch a setting is changed with", switched, want)
	}
	list, _ := json.Marshal(page.List{})
	if want := `{"kind":"list","items":[],"title":""}`; string(list) != want {
		t.Errorf("an empty list is written %s, want %s", list, want)
	}
	for want, preview := range map[string]page.Preview{
		`{"kind":"colours","colours":[],"says":""}`: page.Swatches{},
		`{"kind":"marks","marks":[],"says":""}`:     page.Glyphs{},
		`{"kind":"sketch","says":"3 kept"}`:         page.Sketch{Says: "3 kept"},
	} {
		if written, _ := json.Marshal(preview); string(written) != want {
			t.Errorf("a glimpse is written %s, want %s", written, want)
		}
	}
}

// invariant: an action says what its call asks of the owner by one word, and a name typed says which input is typed;
// a block refuses what its closed lists do not hold.
func TestWhatABlockDoesNotHoldIsRefused(t *testing.T) {
	asked, _ := json.Marshal(page.Ask{Call: "example.free", Label: "Free", Weight: "danger", Asks: page.Asks{Kind: page.AsksName, Input: "machine"}})
	if want := `{"kind":"call","asks":{"kind":"name","input":"machine"},"call":"example.free","label":"Free","weight":"danger"}`; string(asked) != want {
		t.Errorf("an action is written %s, want %s", asked, want)
	}
	waiting, _ := json.Marshal(page.Ask{Call: "example.move", Label: "Move", Weight: "plain", Waits: "the sheet that picks a folder"})
	if want := `{"kind":"call","asks":{"kind":"none"},"call":"example.move","label":"Move","waits":"the sheet that picks a folder","weight":"plain"}`; string(waiting) != want {
		t.Errorf("an action that waits is written %s, want %s", waiting, want)
	}
	silent, _ := json.Marshal(page.Ask{Call: "example.read", Label: "Read", Weight: "plain"})
	if want := `{"kind":"call","asks":{"kind":"none"},"call":"example.read","label":"Read","weight":"plain"}`; string(silent) != want {
		t.Errorf("an action that asks nothing is written %s, want %s", silent, want)
	}
	for want, block := range map[string]page.Block{
		`block 1: a line of "File" is "removed", which is none of [added changed plain]`:                                       page.Code{Title: "File", Lines: []page.Written{{Change: "removed"}}},
		`block 1: the switch of the card "A" makes no press`:                                                                   page.Cards{Title: "Cards", Cards: []page.Card{{Label: "A", Mark: "a", Switch: &page.Switch{}}}},
		"block 1: a share has no label":                                                                                        page.Shares{Rest: page.Share{Amount: page.Quantity{Unit: page.Gigabytes}}},
		`block 1: an amount is in the unit "pints", which is none of [B cores count days GB h KB MB MB/s min ms percent s TB]`: page.Shares{Rest: page.Share{Label: "Free", Amount: page.Quantity{Unit: "pints"}}},
		"block 1: an aside is a meter: it is a badge or text":                                                                  page.Words{Title: "About", Text: "It.", Aside: page.Meter{}},
		"block 1: a row of a tree has no id, no label, or is deeper than a file":                                               page.Browser{None: "None.", Sought: page.Sought{Label: "Search"}, Rows: []page.Twig{{ID: "a", Label: "A", Deep: 3}}},
		"block 1: a paragraph has no title or no words":                                                                        page.Split{Side: []page.Block{page.Words{}}},
		"block 1: a walk has no title, no step, or not exactly one current step":                                               page.Steps{Title: "Setup", Steps: []page.Stage{{Label: "A", Opens: "guide/a"}}},
		"block 1: a step has no label or opens no page":                                                                        page.Steps{Title: "Setup", Steps: []page.Stage{{Label: "A", Current: true}}},
		`block 1: a step was left in the tone "loud", which is none of [bad busy new ok plain warn]`:                           page.Steps{Title: "Setup", Steps: []page.Stage{{Label: "A", Opens: "guide/a", Current: true, Tone: "loud"}}},
		"block 1: a form has no title":                                                                                         page.Form{},
		`block 1: the choice of "Say it" has fewer than two options, or not exactly one picked`: page.Form{Title: "Greeting", Rows: []page.Setting{{Label: "Say it", Control: page.Choice{Options: []page.Choosing{
			{Action: page.Ask{Call: "example.off", Label: "Off", Weight: "plain"}},
			{Action: page.Ask{Call: "example.say", Label: "1 h", Weight: "plain"}},
		}}}}},
		`block 1: the switch of "Loud" makes no press`:        page.Form{Title: "Greeting", Rows: []page.Setting{{Label: "Loud", Control: page.Switch{}}}},
		`block 1: the setting "Loud" is changed with nothing`: page.Form{Title: "Greeting", Rows: []page.Setting{{Label: "Loud"}}},
		"block 1: a list has no title":                        page.List{Items: []page.Item{{Label: "A", Tone: page.OK}}},
		`block 1: an item of "Steps" has no label, or the tone "loud", which is none of [bad busy new ok plain warn]`: page.List{Title: "Steps", Items: []page.Item{{Label: "A", Tone: "loud"}}},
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
