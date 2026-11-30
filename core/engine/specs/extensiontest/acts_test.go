package extensiontest_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
)

type (
	unasked struct{}
	shelf   struct {
		Machine string `json:"machine"`
	}
)

var (
	shelved = extension.Declaration[unasked, shelf]{Name: "shelf.read", Summary: "Read the shelf.", Example: "shelf read dev"}
	emptied = extension.Declaration[unasked, shelf]{Name: "shelf.empty", Summary: "Empty the shelf.", Example: "shelf empty dev"}
)

// value: an extension of one page whose head offers the call `pressed`, and that declares `declared` as its acts.
func offering(pressed string, declared ...string) extension.Extension {
	read := func(_ context.Context, _ extension.Machine, _ unasked) (shelf, error) {
		return shelf{Machine: "dev"}, nil
	}
	drawn := func(json.RawMessage) (extension.Document, error) {
		return extension.Document{Says: "dev · the shelf", Actions: []extension.Button{extension.Ask{Call: pressed, Label: "Empty", Weight: "plain", Asks: extension.Asks{Kind: extension.AsksNothing}, Target: "dev"}}}, nil
	}
	return extension.Extension{
		Name:     "shelf",
		Summary:  "A shelf a page empties.",
		Space:    extension.MachineSpace,
		Calls:    []extension.Call{extension.Bind(shelved, read), extension.Bind(emptied, read)},
		Commands: []extension.Command{{Call: shelved.Name, On: extension.OnMachine}, {Call: emptied.Name, On: extension.OnMachine}},
		Pages:    []extension.Page{{ID: "shelf", Title: "Shelf", Icon: extension.PlugIcon, Order: 9, Pattern: extension.Listing, Answers: shelved.Name, Acts: declared, Blocks: drawn}},
	}
}

func unopened(context.Context, string) (extension.Machine, error) { return nil, nil }

// invariant: a page names the calls its buttons make: the core holds no page that offers what is no call of its
// extension, and a document whose button makes a call its page did not declare never reaches a face, so the list the
// desktop lets through is the whole of what a page can ask.
func TestAPageOffersOnlyTheActsItDeclares(t *testing.T) {
	declared := offering(emptied.Name, emptied.Name)
	if err := host.Validate(declared); err != nil {
		t.Fatalf("a page that declares its one act: %v", err)
	}
	if _, err := host.Reads(declared, declared.Pages[0], unopened)(context.Background(), "dev", ""); err != nil {
		t.Errorf("a page whose button makes the act it declares: %v", err)
	}
	if err := host.Validate(offering(emptied.Name, emptied.Name, "shelf.burn")); err == nil || !strings.Contains(err.Error(), `offers the act "shelf.burn", which is no call of the extension`) {
		t.Errorf("a page that declares an act that is no call: %v", err)
	}
	undeclared := offering(emptied.Name)
	_, err := host.Reads(undeclared, undeclared.Pages[0], unopened)(context.Background(), "dev", "")
	if err == nil || !strings.Contains(err.Error(), "the page shelf offers the call shelf.empty, which is none of the acts it declares") {
		t.Errorf("a document whose button makes a call its page does not declare: %v", err)
	}
}
