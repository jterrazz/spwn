package calls

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/core/journal"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
)

func TestARunThatCouldNotWriteTheSkillKeepsAFailedLineForIt(t *testing.T) {
	want := journal.Line{Text: "spwn skill", Detail: "not written: permission denied", Outcome: journal.Failed}
	for name, lines := range map[string][]journal.Line{
		"apply":  keptApply(ApplyIn{Machinefile: "dev"}, machinefile.Applied{SkillFailed: "permission denied"}, nil),
		"update": keptUpgrade(UpgradeIn{Machinefile: "dev"}, machinefile.Upgraded{SkillFailed: "permission denied"}, nil),
	} {
		if len(lines) != 2 || lines[1].Text != want.Text || lines[1].Detail != want.Detail || lines[1].Outcome != want.Outcome {
			t.Errorf("%s keeps %+v; want its own line, then %+v", name, lines, want)
		}
	}
	for name, lines := range map[string][]journal.Line{
		"apply":  keptApply(ApplyIn{Machinefile: "dev"}, machinefile.Applied{}, nil),
		"update": keptUpgrade(UpgradeIn{Machinefile: "dev"}, machinefile.Upgraded{}, nil),
	} {
		if len(lines) != 1 {
			t.Errorf("%s that wrote the skill keeps %+v; want its own line alone", name, lines)
		}
	}
}

func TestARunThatLeftASkillFolderAsALinkKeepsOneDoneLineForAllOfThem(t *testing.T) {
	left := []string{"~/.agents/skills/spwn", "~/.claude/skills/spwn"}
	want := journal.Line{Text: "spwn skill", Detail: "left as a link: ~/.agents/skills/spwn, ~/.claude/skills/spwn"}
	for name, lines := range map[string][]journal.Line{
		"apply":  keptApply(ApplyIn{Machinefile: "dev"}, machinefile.Applied{SkillLeft: left}, nil),
		"update": keptUpgrade(UpgradeIn{Machinefile: "dev"}, machinefile.Upgraded{SkillLeft: left}, nil),
	} {
		if len(lines) != 2 || lines[1].Text != want.Text || lines[1].Detail != want.Detail || lines[1].Outcome != journal.Done {
			t.Errorf("%s keeps %+v; want its own line, then %+v", name, lines, want)
		}
	}
	lines := keptApply(ApplyIn{Machinefile: "dev"}, machinefile.Applied{SkillFailed: "permission denied", SkillLeft: left[1:]}, nil)
	if len(lines) != 3 || lines[1].Outcome != journal.Failed || lines[2].Detail != "left as a link: ~/.claude/skills/spwn" || lines[2].Outcome != journal.Done {
		t.Errorf("a run that failed one copy and left the other keeps %+v; want the failed line, then the left one", lines)
	}
}
