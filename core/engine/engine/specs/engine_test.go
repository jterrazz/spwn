package specs_test

import (
	"context"
	"strings"
	"testing"

	"spwn.sh/core/engine/engine"
	"spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/command"
	"spwn.sh/core/kernel/configuration"
	"spwn.sh/extensions/example"
)

// invariant: the engine composes with no space: handed no brick of the Machine, the Agent or the OS space, it holds
// its own parts and the extensions, answers its own calls, and says of any machine that it is not there.
func TestTheEngineComposesWithNoSpace(t *testing.T) {
	composed, err := engine.Over(fake.Configuration{}, &fake.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{}, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, part := range composed.Parts {
		names = append(names, part.Name)
	}
	if len(names) != 2 || names[0] != "permissions" || names[1] != "example" {
		t.Errorf("with no space, the parts are %v: the engine's own, then the extension", names)
	}
	for _, c := range []struct {
		does string
		args []string
		exit int
		says string
	}{
		{"it says what it holds", []string{"extensions", "list"}, 0, ""},
		{"it says how it runs", []string{"configuration", "show"}, 0, ""},
		{"no machine is there", []string{"engine", "beat", "dev"}, 2, "extension.no-machine: dev"},
		{"and none for a part either", []string{"permissions", "list", "dev"}, 2, "extension.no-machine: dev"},
	} {
		exit, _, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), c.args)
		if int(exit) != c.exit || refused != c.says {
			t.Errorf("%s: exit %d, refused %q", c.does, exit, refused)
		}
	}
}

// value: the section a face of the proofs declares, which no brick reads.
type shown struct {
	Width int `json:"width" default:"80" help:"the columns a line is drawn in"`
}

// invariant: a section the face declares is resolved beside the engine's, from the file and its one variable, and
// `configuration show` lists it; a key it does not declare is refused like any other.
func TestTheSectionOfAFaceIsResolvedBesideTheEngine(t *testing.T) {
	face := configuration.Declare[shown]("face", "How the face of the proofs draws.")
	world := engine.World{Project: t.TempDir(), Faces: []configuration.Section{face}}
	source := fake.Configuration{Variables: map[string]string{"SPWN_FACE_WIDTH": "120"}}
	composed, err := engine.Over(source, &fake.Clock{}, world, engine.Spaces{})
	if err != nil {
		t.Fatal(err)
	}
	if last := composed.Sections[len(composed.Sections)-1]; last.Name != "face" || last.Variable("width") != "SPWN_FACE_WIDTH" {
		t.Errorf("the sections end with %q, want the face's", last.Name)
	}
	_, answered, refused := command.Program{Name: "spwn", Calls: composed.Calls}.Told(context.Background(), []string{"configuration", "show"})
	if refused != "" || !strings.Contains(answered, `{"name":"face"`) || !strings.Contains(answered, `"value":"120"`) {
		t.Errorf("configuration show: %q, refused %q", answered, refused)
	}
	stray := fake.Configuration{Sections: map[string]map[string]string{"face": {"height": "9"}}}
	if _, err := engine.Over(stray, &fake.Clock{}, world, engine.Spaces{}); err == nil || err.Error() != "configuration.refused: the file sets `face.height`, a key its section does not declare" {
		t.Errorf("a key the face does not declare: %v", err)
	}
}
