package plugin_test

import (
	"testing"

	"spwn.sh/core/kernel/step"
	"spwn.sh/core/plugin"
)

func TestAnEffectIsHeldOnlyWithItsTakingBackEachStepSayingItsWrites(t *testing.T) {
	set := func(string) ([]plugin.Step, error) { return nil, nil }
	undo := []plugin.Step{plugin.Writes("take it back", []string{"undo"}, ".wallpaper")}
	for _, c := range []struct {
		does  string
		given plugin.Effect
		says  string
	}{
		{"a whole effect", plugin.Effect{Name: "wallpaper", Set: set, Undo: undo}, ""},
		{"no name", plugin.Effect{Set: set, Undo: undo}, "its name is not lowercase letters, digits and dashes"},
		{"nothing set", plugin.Effect{Name: "wallpaper", Undo: undo}, "it sets nothing"},
		{"no undo", plugin.Effect{Name: "wallpaper", Set: set}, "it has no undo: every effect has its taking back"},
		{"an undo that runs nothing", plugin.Effect{Name: "wallpaper", Set: set, Undo: []plugin.Step{plugin.Writes("nothing", nil)}}, "its undo, step 1: it says or runs nothing"},
		{"an undo that cannot say its writes", plugin.Effect{Name: "wallpaper", Set: set, Undo: []plugin.Step{step.WritesUnknown("run a script", []string{"bash"}, "a script")}}, "its undo, step 1: it cannot say what it writes (a script), and a step of an effect says every file it changes"},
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
