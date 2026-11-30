package specs_test

import (
	"context"
	"encoding/json"
	"testing"

	"spwn.sh/core/agent/sandbox"
	sandboxes "spwn.sh/core/agent/sandbox/contract"
	"spwn.sh/core/engine/link/contract"
	"spwn.sh/core/engine/link/specs/linktest"
	"spwn.sh/core/engine/system/specs/contracttest"
	"spwn.sh/core/kernel/confirmation"
)

// invariant: a paired Mac that asks `sandboxes create` over the link to share a folder with no machine named, a
// folder of the Mac that answers, is refused as `link.local` before any file is written; a sandbox that shares a
// folder of a machine named, or none, is made for it; the same sandbox asked at this Mac is made as it always was.
func TestAPairedMacNeverSharesAFolderOfThisMac(t *testing.T) {
	whose := func(context.Context) (string, error) { return "", nil }
	here := newProject(t)
	calls := sandbox.Compose(here.root, here.open, whose, known, there)
	a := linktest.New(t, "studio", "0.42.0", linktest.Option{Adds: sandbox.Compose(t.TempDir(), contracttest.Door, whose, known, there)})
	b := linktest.New(t, "mini", "0.42.0", linktest.Option{Adds: calls})
	a.Pair(t, b, "")
	b.Pair(t, a, "")
	ab, _, err, _ := linktest.Join(t, a, b)
	if err != nil {
		t.Fatal(err)
	}
	for name, in := range map[string]sandboxes.CreateInput{
		"built": {Machine: "build", Name: "built", Workspace: []string{"data=/srv/data:ro"}},
		"bare":  {Name: "bare", Agent: []string{"neo"}},
	} {
		var shown sandboxes.Shown
		if err := a.Link.Ask(context.Background(), ab, sandboxes.Create.Name, in, &shown); err != nil {
			t.Errorf("%s, asked by a paired Mac: %v", name, err)
		}
		if held := here.holds("sandboxes/" + name + ".yaml"); held == "<absent>" {
			t.Errorf("%s, asked by a paired Mac, was not written", name)
		}
	}
	answer := a.Forge(b, a.Line, sandboxes.Create.Name, `{"name":"home","workspace":["/Users/someone"]}`)
	if answer.Failure == nil || answer.Failure.Code != string(contract.Local.Code) {
		t.Errorf("a folder of this Mac shared for a paired Mac: %+v", answer)
	}
	if held := here.holds("sandboxes/home.yaml"); held != "<absent>" {
		t.Fatalf("a refused sandbox was written: %q", held)
	}
	raw := json.RawMessage(`{"name":"home","workspace":["/Users/someone"]}`)
	for _, handler := range calls {
		if handler.Meta().Name == sandboxes.Create.Name {
			if _, err := handler.Invoke(confirmation.Given(context.Background()), raw, nil); err != nil {
				t.Fatalf("the same sandbox asked at this Mac: %v", err)
			}
		}
	}
	if held := here.holds("sandboxes/home.yaml"); held == "<absent>" {
		t.Error("the sandbox asked at this Mac was not written")
	}
}
