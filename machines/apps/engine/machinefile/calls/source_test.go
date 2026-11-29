package calls

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
)

// value: preferences as a file holds them, one JSON document per group.
type groups map[string]string

func (g groups) Read(group string, v any) error {
	if raw, ok := g[group]; ok {
		return json.Unmarshal([]byte(raw), v)
	}
	return nil
}

func (g groups) Write(group string, v any) error {
	raw, err := json.Marshal(v)
	g[group] = string(raw)
	return err
}

// value: a repository that answers, once what happens meanwhile is done.
type slowRemote struct{ meanwhile func() }

func (r slowRemote) Reach(context.Context, contract.SharedSource) error {
	r.meanwhile()
	return nil
}

func TestASourceAddedWhileTheRepositoryIsAskedIsNeverWrittenOver(t *testing.T) {
	prefs := contract.NewSourcePrefs(groups{})
	first := contract.SharedSource{Name: "first", URL: "https://example.com/first.git"}
	d := Deps{Prefs: prefs, Remote: slowRemote{meanwhile: func() {
		if err := prefs.Follow(first); err != nil {
			t.Fatal(err)
		}
	}}}
	_, err := Add.Run(t.Context(), d, AddIn{Name: "second", URL: "https://example.com/second.git"}, nil)
	var refused *fail.Error
	if !errors.As(err, &refused) || refused.Code != SourceHeld || refused.Subject != "first" {
		t.Errorf("an add that lost the race answered %v; want it refused as %s, naming first", err, SourceHeld)
	}
	if held, ok, _ := prefs.Get(); !ok || held != first {
		t.Errorf("the preferences hold %+v (%v); want first, the source that landed meanwhile, left as it was", held, ok)
	}
}

func TestTheSameSourceAddedMeanwhileIsWrittenAsItIs(t *testing.T) {
	prefs := contract.NewSourcePrefs(groups{})
	src := contract.SharedSource{Name: "studio", URL: "https://example.com/studio.git"}
	d := Deps{Prefs: prefs, Remote: slowRemote{meanwhile: func() {
		if err := prefs.Follow(src); err != nil {
			t.Fatal(err)
		}
	}}}
	if _, err := Add.Run(t.Context(), d, AddIn{Name: src.Name, URL: src.URL}, nil); err != nil {
		t.Errorf("an add of the very source that landed meanwhile: %v; want it done", err)
	}
	if held, ok, _ := prefs.Get(); !ok || held != src {
		t.Errorf("the preferences hold %+v (%v); want %+v", held, ok, src)
	}
}
