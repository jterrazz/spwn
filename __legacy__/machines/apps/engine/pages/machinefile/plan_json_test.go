package machinefile_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	pagemachinefile "github.com/jterrazz/studio-station/apps/engine/pages/machinefile"
)

func TestARunsDocumentSaysWhyTheSkillWasNotWrittenAndNothingWhenItWas(t *testing.T) {
	const why = "open ~/.agents/skills/spwn/SKILL.md: permission denied"
	for _, c := range []struct {
		name   string
		failed string
		doc    any
	}{
		{"apply", why, pagemachinefile.AppliedContract("station.machinefile.apply/v2", machinefile.Applied{SkillFailed: why}, nil, nil)},
		{"update", why, pagemachinefile.UpgradedContract("station.machinefile.upgrade/v2", machinefile.Upgraded{SkillFailed: why}, nil)},
		{"apply that wrote it", "", pagemachinefile.AppliedContract("station.machinefile.apply/v2", machinefile.Applied{}, nil, nil)},
		{"update that wrote it", "", pagemachinefile.UpgradedContract("station.machinefile.upgrade/v2", machinefile.Upgraded{}, nil)},
	} {
		body, err := json.Marshal(c.doc)
		if err != nil {
			t.Fatal(err)
		}
		var keys map[string]any
		if err := json.Unmarshal(body, &keys); err != nil {
			t.Fatal(err)
		}
		got, said := keys["skill_failed"]
		switch {
		case c.failed == "" && said:
			t.Errorf("%s: skill_failed is %v; want it absent: %s", c.name, got, body)
		case c.failed != "" && got != c.failed:
			t.Errorf("%s: skill_failed is %v; want %q: %s", c.name, got, c.failed, body)
		}
	}
	plan := pagemachinefile.PlanContract("station.machinefile.plan/v2", machinefile.Plan{})
	if body, _ := json.Marshal(plan); strings.Contains(string(body), "skill_failed") || strings.Contains(string(body), "skill_left") {
		t.Errorf("a plan says skill_failed or skill_left: %s", body)
	}
}

// invariant: a run's document names each copy of the skill left as a link,
// in skill_left, and says nothing of it when none was.
func TestARunsDocumentNamesEachSkillCopyLeftAsALink(t *testing.T) {
	left := []string{"~/.claude/skills/spwn to ~/dotfiles/spwn"}
	for _, c := range []struct {
		name string
		left []string
		doc  any
	}{
		{"apply", left, pagemachinefile.AppliedContract("station.machinefile.apply/v2", machinefile.Applied{SkillLeft: left}, nil, nil)},
		{"update", left, pagemachinefile.UpgradedContract("station.machinefile.upgrade/v2", machinefile.Upgraded{SkillLeft: left}, nil)},
		{"apply that left none", nil, pagemachinefile.AppliedContract("station.machinefile.apply/v2", machinefile.Applied{}, nil, nil)},
		{"update that left none", nil, pagemachinefile.UpgradedContract("station.machinefile.upgrade/v2", machinefile.Upgraded{}, nil)},
	} {
		body, err := json.Marshal(c.doc)
		if err != nil {
			t.Fatal(err)
		}
		var keys struct {
			SkillLeft *[]string `json:"skill_left"`
		}
		if err := json.Unmarshal(body, &keys); err != nil {
			t.Fatal(err)
		}
		switch {
		case c.left == nil && keys.SkillLeft != nil:
			t.Errorf("%s: skill_left is %q; want it absent: %s", c.name, *keys.SkillLeft, body)
		case c.left != nil && (keys.SkillLeft == nil || strings.Join(*keys.SkillLeft, "|") != strings.Join(c.left, "|")):
			t.Errorf("%s: skill_left is absent or wrong; want %q: %s", c.name, c.left, body)
		}
	}
}
