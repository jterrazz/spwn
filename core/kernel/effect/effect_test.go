package effect_test

import (
	"testing"

	"spwn.sh/core/kernel/effect"
)

func TestAnEffectIsHeldOnlyWithItsTakingBack(t *testing.T) {
	set := func(string) ([]effect.Step, error) { return nil, nil }
	undo := []effect.Step{{Does: "take it back", Run: []string{"undo"}}}
	for _, c := range []struct {
		does  string
		given effect.Effect
		says  string
	}{
		{"a whole effect", effect.Effect{Name: "wallpaper", Set: set, Undo: undo}, ""},
		{"no name", effect.Effect{Set: set, Undo: undo}, "its name is not lowercase letters, digits and dashes"},
		{"nothing set", effect.Effect{Name: "wallpaper", Undo: undo}, "it sets nothing"},
		{"no undo", effect.Effect{Name: "wallpaper", Set: set}, "it has no undo: every effect has its taking back"},
		{"an undo that runs nothing", effect.Effect{Name: "wallpaper", Set: set, Undo: []effect.Step{{Does: "nothing"}}}, "it undoes with a step that says or runs nothing"},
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
