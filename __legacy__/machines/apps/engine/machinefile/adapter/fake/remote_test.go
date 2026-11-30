package fake_test

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/adapter/fake"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

func TestTheWorldsRepositoriesAreReachedByTheContract(t *testing.T) {
	contracttest.Remote(t, func(_ *testing.T, state contracttest.RemoteState) contract.Remote {
		w := &world.World{Sources: map[string]*world.Repository{contracttest.RemoteURL: {Head: head, Commits: map[string]map[string]string{head: {}}}}}
		switch state {
		case contracttest.RemoteGone:
			w.Sources = nil
		case contracttest.RemoteSignIn:
			w.Script = []world.Fault{{Call: "Remote.SignIn", Times: 1}}
		case contracttest.RemoteAnswers:
		}
		return fake.RemoteOf(w)
	})
}

func TestAScriptedReachIsAURLThatDoesNotAnswer(t *testing.T) {
	w := &world.World{
		Sources: map[string]*world.Repository{contracttest.RemoteURL: {Head: head, Commits: map[string]map[string]string{head: {}}}},
		Script:  []world.Fault{{Call: "Remote.Reach", Times: 1}},
	}
	src := contract.SharedSource{Name: "studio", URL: contracttest.RemoteURL}
	err := fake.RemoteOf(w).Reach(t.Context(), src)
	if err == nil || err.Error() != "the source studio cannot be read: its url does not answer" {
		t.Errorf("a scripted reach: %v; want a url that does not answer", err)
	}
	if err := fake.RemoteOf(w).Reach(t.Context(), src); err != nil {
		t.Errorf("the fault is spent, and the repository answers: %v", err)
	}
}
