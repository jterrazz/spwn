package specs_test

import (
	"context"
	"fmt"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/command"
)

// invariant: the engine judges whether a face can read it, by the extension API the face says it speaks: the same
// invariant: one is compatible; another is incompatible, in the engine's own sentence, which names the older side and
// invariant: what to update; a number that is none is refused.
func TestTheEngineJudgesAFaceByTheExtensionAPIItSpeaks(t *testing.T) {
	composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{})
	if err != nil {
		t.Fatal(err)
	}
	program := command.Program{Name: "spwn", Calls: composed.Calls}
	for _, c := range []struct {
		does     string
		speaks   string
		exit     int
		answered string
		refused  string
	}{
		{"a face that speaks its API reads it", fmt.Sprint(extension.API), 0, `{"compatible":true}` + "\n", ""},
		{"a face that speaks an older one is told to update itself", fmt.Sprint(extension.API - 1), 0, fmt.Sprintf(`{"compatible":false,"says":"This app speaks extension API %d, older than the %d the engine speaks. Nothing is read until they match: update the app."}`, extension.API-1, extension.API) + "\n", ""},
		{"a face that speaks a newer one is told to update Spwn", fmt.Sprint(extension.API + 1), 0, fmt.Sprintf(`{"compatible":false,"says":"The engine speaks extension API %d, older than the %d this app speaks. Nothing is read until they match: update Spwn."}`, extension.API, extension.API+1) + "\n", ""},
		{"a number that is none is refused", "nineteen", 2, "", "engine.bad-api: nineteen"},
	} {
		exit, answered, refused := program.Told(context.Background(), []string{"engine", "judge", "--api", c.speaks})
		if int(exit) != c.exit || answered != c.answered || refused != c.refused {
			t.Errorf("%s: exit %d, answered %q, refused %q", c.does, exit, answered, refused)
		}
	}
}
