package step_test

import (
	"reflect"
	"slices"
	"testing"

	"spwn.sh/core/kernel/step"
)

func TestAStepIsBuiltOnlyByItsTwoConstructors(t *testing.T) {
	shape := reflect.TypeFor[step.Step]()
	for i := range shape.NumField() {
		if field := shape.Field(i); field.IsExported() {
			t.Errorf("the field %s of a step is open: a step written as a literal would say nothing of its writes", field.Name)
		}
	}
}

func TestAStepSaysItsWritesOrWhyItCannot(t *testing.T) {
	for _, c := range []struct {
		does  string
		given step.Step
		says  string
	}{
		{"a step that writes a file", step.Writes("write the key", []string{"git", "config"}, ".gitconfig"), ""},
		{"a step that writes nothing", step.Writes("say hello", []string{"echo", "hello"}), ""},
		{"a step whose writes cannot be said", step.WritesUnknown("run the script", []string{"bash", "-c", "x"}, "a script says nothing of what it writes"), ""},
		{"a step built by neither", step.Step{}, "it says or runs nothing"},
		{"a step that runs nothing", step.Writes("say hello", nil), "it says or runs nothing"},
		{"unknown writes with no reason", step.WritesUnknown("run it", []string{"x"}, ""), "it was built by neither Writes nor WritesUnknown"},
	} {
		said := ""
		if err := c.given.Sound(); err != nil {
			said = err.Error()
		}
		if said != c.says {
			t.Errorf("%s: got %q, want %q", c.does, said, c.says)
		}
	}
}

func TestAStepKeepsWhatItWasBuiltWith(t *testing.T) {
	run := []string{"git", "config"}
	built := step.Writes("write the key", run, ".gitconfig").AsRoot()
	run[0] = "rm"
	if built.Run()[0] != "git" || !built.Root() || !slices.Equal(built.Files(), []string{".gitconfig"}) || built.Does() != "write the key" {
		t.Errorf("a step changed after it was built: %v %v %v", built.Run(), built.Root(), built.Files())
	}
	if why, unknown := step.WritesUnknown("run", []string{"x"}, "a script").Unknown(); !unknown || why != "a script" {
		t.Errorf("unknown writes read as %q, %v", why, unknown)
	}
	if _, unknown := built.Unknown(); unknown {
		t.Error("a step that says its writes reads as unknown")
	}
}
