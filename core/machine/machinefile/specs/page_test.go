package specs_test

import (
	"encoding/json"
	"testing"

	"spwn.sh/core/machine/machinefile/page"
)

// invariant: the page of a Machinefile is the plan the engine answered: its steps in their order, an admin step
// marked, and its digest; its one Apply is made on the machine of the plan, hands back that digest as `seen` and asks
// a yes. A plan with nothing to do offers no Apply.
func TestThePageOfAMachinefileAppliesThePlanItShowsAndNoOther(t *testing.T) {
	planned := `{"machine":"dev","file":"machines/dev.yaml","digest":"6f5fd6b874e3a3ad","steps":[{"key":"tools","does":"install git","run":"apt-get install -y git","root":true},{"key":"dotfiles","does":"write .gitconfig","run":"write ~/.gitconfig"}]}`
	document, err := page.Plan(json.RawMessage(planned))
	if err != nil {
		t.Fatal(err)
	}
	written, err := json.Marshal(document)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"actions":[{"kind":"call","arguments":{"seen":"6f5fd6b874e3a3ad"},"asks":{"kind":"yes"},"call":"machinefile.apply","label":"Apply","target":"dev","weight":"primary"}],` +
		`"blocks":[{"kind":"facts","facts":[{"label":"File","value":{"kind":"text","quiet":false,"text":"machines/dev.yaml"}},{"label":"Digest","value":{"kind":"text","quiet":false,"text":"6f5fd6b874e3a3ad"}}],"title":"Plan"},` +
		`{"kind":"table","columns":["Key","Does","Runs","As"],"none":"Nothing to do: dev is what machines/dev.yaml declares.","rows":[` +
		`[{"kind":"text","quiet":false,"text":"tools"},{"kind":"text","quiet":false,"text":"install git"},{"kind":"text","quiet":true,"text":"apt-get install -y git"},{"kind":"badge","text":"Admin","tone":"warn"}],` +
		`[{"kind":"text","quiet":false,"text":"dotfiles"},{"kind":"text","quiet":false,"text":"write .gitconfig"},{"kind":"text","quiet":true,"text":"write ~/.gitconfig"},{"kind":"badge","text":"User","tone":"plain"}]],"title":"Steps"}],` +
		`"says":"machines/dev.yaml · 2 steps"}`
	if string(written) != want {
		t.Errorf("the page of a plan is\n%s\nwant\n%s", written, want)
	}
	empty, err := page.Plan(json.RawMessage(`{"machine":"dev","file":"machines/dev.yaml","digest":"e3b0c44298fc1c14","steps":[]}`))
	if err != nil || len(empty.Actions) != 0 || empty.Says != "machines/dev.yaml · 0 steps" {
		t.Errorf("a plan with nothing to do: %+v (%v)", empty, err)
	}
}
