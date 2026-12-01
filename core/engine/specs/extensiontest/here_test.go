package extensiontest_test

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/engine/host"
	"spwn.sh/core/extension"
	"spwn.sh/extensions/example"
)

type fetched struct {
	From string `json:"from" call:"argument" help:"a file of the machine, or of the Mac that answers when it starts with mac:"`
}

// invariant: an extension's call says whether its input names a path of the Mac that answers as its own declaration
// reads that input: the machine the host adds is taken out first, so a far call is refused for the path it names and
// never for the machine it acts on.
func TestAnExtensionSaysWhichOfItsInputsIsAPathOfTheMacThatAnswers(t *testing.T) {
	e := example.Extension()
	e.Calls = append(slices.Clone(e.Calls), extension.Bind(extension.Declaration[fetched, nothing]{
		Name:    "example.fetch",
		Summary: "Fetch a file.",
		Example: "example fetch notes.txt --on dev",
		Far:     true,
		Here:    func(in fetched) bool { return strings.HasPrefix(in.From, "mac:") },
	}, func(context.Context, extension.Machine, fetched) (nothing, error) {
		return nothing{}, nil
	}))
	for _, handler := range host.Calls(e, nil, nil) {
		meta := handler.Meta()
		if meta.Name != "example.fetch" {
			continue
		}
		for raw, want := range map[string]bool{
			`{"machine":"dev","from":"notes.txt"}`:      false,
			`{"from":"notes.txt"}`:                      false,
			`{"machine":"dev","from":"mac:/proof/x/a"}`: true,
			`{"machine":"dev","from":1}`:                true,
		} {
			if meta.Here == nil || meta.Here(json.RawMessage(raw)) != want {
				t.Errorf("%s: names a path of the Mac that answers: want %v", raw, want)
			}
		}
		return
	}
	t.Fatal("the host answers no example.fetch")
}
