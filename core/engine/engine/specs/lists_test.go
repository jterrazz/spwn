package specs_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	configured "spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/extensions/example"
)

// invariant: a list of a space declares no act, so a document of a list whose button makes a call is refused before
// it reaches a face, as a page of a part's is for a call it did not declare.
func TestAListWhoseDocumentOffersACallIsRefused(t *testing.T) {
	pressed := func(json.RawMessage) (extension.Document, error) {
		return extension.Document{Says: "the shelf", Actions: []extension.Button{extension.Ask{Call: "shelf.empty", Label: "Empty", Weight: "plain", Asks: extension.Asks{Kind: extension.AsksNothing}}}}, nil
	}
	answer := func(context.Context, *call.Router) (any, error) { return map[string]any{}, nil }
	spaces := engine.Spaces{Lists: []engine.List{{ID: "shelf", Title: "Shelf", Mark: "layers", Group: "Work", Order: 9, Space: extension.OSSpace, Pattern: extension.Listing, Answer: answer, Blocks: pressed}}}
	core, err := engine.Over(configured.Configuration{}, &configured.Clock{}, engine.World{Project: t.TempDir()}, spaces, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	for _, handler := range core.Calls {
		if handler.Meta().Name != "pages.read" {
			continue
		}
		_, err := handler.Invoke(context.Background(), json.RawMessage(`{"page":"os/shelf"}`), nil)
		if err == nil || !strings.Contains(err.Error(), "the page shelf offers the call shelf.empty, which is none of the acts it declares") {
			t.Errorf("a list whose button makes a call: %v", err)
		}
		return
	}
	t.Fatal("the engine lists no pages.read")
}

type unasked struct{}

// value: a part of the core of one page that declares `declared` as its act.
func tally(declared string) func(engine.Given) []extension.Extension {
	read := extension.Declaration[unasked, unasked]{Name: "tally.read", Summary: "Read the tally.", Example: "tally read"}
	drawn := func(json.RawMessage) (extension.Document, error) { return extension.Document{Says: "the tally"}, nil }
	part := extension.Extension{
		Name:    "tally",
		Summary: "A tally a page shows.",
		Calls:   []extension.Call{extension.Bind(read, func(context.Context, extension.Machine, unasked) (unasked, error) { return unasked{}, nil })},
		Pages:   []extension.Page{{ID: "tally", Title: "Tally", Icon: extension.PlugIcon, Order: 9, Pattern: extension.Listing, Answers: read.Name, Acts: []string{declared}, Blocks: drawn}},
	}
	return func(engine.Given) []extension.Extension { return []extension.Extension{part} }
}

// invariant: an act a part of the core declares is a call the program answers: the call of another brick of the core,
// as Overview declares `needs.fix`, composes; a name no brick answers is refused before the program runs.
func TestAPartOfTheCoreDeclaresOnlyACallTheProgramAnswers(t *testing.T) {
	over := func(declared string) error {
		_, err := engine.Over(configured.Configuration{}, &configured.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{Parts: tally(declared)}, example.Extension())
		return err
	}
	if err := over("needs.fix"); err != nil {
		t.Errorf("a part of the core that declares the call of the needs brick: %v", err)
	}
	if err := over("needs.burn"); err == nil || !strings.Contains(err.Error(), `tally: the page tally offers the act "needs.burn", which no brick of the program answers`) {
		t.Errorf("a part of the core that declares a call no brick answers: %v", err)
	}
}
