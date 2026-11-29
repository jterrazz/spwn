package effecttest_test

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/plugin"
	"spwn.sh/core/plugin/specs/effecttest"
)

func editor(set []plugin.Step, undo ...plugin.Step) plugin.Effect {
	return plugin.Effect{
		Name:    "git-editor",
		Summary: "The editor git opens.",
		Set: func(value string) ([]plugin.Step, error) {
			if value != "vi" {
				return nil, errors.New("it is `vi`")
			}
			return set, nil
		},
		Undo: undo,
	}
}

var (
	setEditor   = plugin.Step{Does: "open vi", Run: []string{"git", "config", "--global", "core.editor", "vi"}}
	unsetEditor = plugin.Step{Does: "open the default", Run: []string{"git", "config", "--global", "--unset-all", "core.editor"}}
	unsetPager  = plugin.Step{Does: "page with the default", Run: []string{"git", "config", "--global", "--unset-all", "core.pager"}}
)

func TestAnEffectWhoseUndoTakesBackWhatItSetIsProved(t *testing.T) {
	if got := effecttest.Check(editor([]plugin.Step{setEditor}, unsetEditor), "vi"); len(got) > 0 {
		t.Errorf("got %q", got)
	}
}

func TestAnEffectThatLeavesAKeyBehindIsRefusedOnEachSystem(t *testing.T) {
	setPager := plugin.Step{Does: "page with less", Run: []string{"git", "config", "--global", "core.pager", "less"}}
	got := effecttest.Check(editor([]plugin.Step{setEditor, setPager}, unsetEditor), "vi")
	want := []string{
		"git-editor on ubuntu-24.04: set \"vi\" then undo leaves git: core.pager=less, where a fresh machine had git: nothing",
		"git-editor on macos: set \"vi\" then undo leaves git: core.pager=less, where a fresh machine had git: nothing",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

func TestAStepThatFailsAndAValueRefusedAreSaid(t *testing.T) {
	got := effecttest.Check(editor([]plugin.Step{setEditor}, unsetEditor, unsetPager), "vi", "emacs")
	want := []string{
		"git-editor on ubuntu-24.04: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case",
		"git-editor on ubuntu-24.04: \"emacs\" is refused: it is `vi`",
		"git-editor on macos: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case",
		"git-editor on macos: \"emacs\" is refused: it is `vi`",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

const editorManifest = "kind: plugin\nname: git-editor\nsummary: 'The editor git opens.'\nsettings:\n    - name: git-editor\n      summary: 'The editor.'\n      values: [vi]\n      effect: true\n"

func TestAManifestRunsEachEffectItSaysWithEachValueItTakes(t *testing.T) {
	effects := []plugin.Effect{editor([]plugin.Step{setEditor}, unsetEditor)}
	if err := effecttest.Run(effects)([]byte(editorManifest)); err != nil {
		t.Errorf("the manifest: %v", err)
	}
	unsaid := strings.Replace(editorManifest, "      effect: true\n", "", 1)
	if err := effecttest.Run(effects)([]byte(unsaid)); err == nil || err.Error() != "no setting of the document has an effect: nothing is set on a system" {
		t.Errorf("without effect: got %v", err)
	}
	if err := effecttest.Run(nil)([]byte(editorManifest)); err == nil || err.Error() != "the setting git-editor has an effect, and no effect has its name" {
		t.Errorf("with no effect named so: got %v", err)
	}
	leaving := []plugin.Effect{editor([]plugin.Step{setEditor}, unsetPager)}
	want := "git-editor on ubuntu-24.04: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case; " +
		"git-editor on ubuntu-24.04: set \"vi\" then undo leaves git: core.editor=vi, where a fresh machine had git: nothing; " +
		"git-editor on macos: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case; " +
		"git-editor on macos: set \"vi\" then undo leaves git: core.editor=vi, where a fresh machine had git: nothing"
	if err := effecttest.Run(leaving)([]byte(editorManifest)); err == nil || err.Error() != want {
		t.Errorf("an effect that leaves a key: got %v", err)
	}
}

func TestAStepNoClaimCoversIsSaidInItsWords(t *testing.T) {
	listed := plugin.Step{Does: "list them", Run: []string{"git", "config", "--list"}}
	got := effecttest.Check(editor([]plugin.Step{setEditor, listed}, unsetEditor), "vi")
	want := []string{
		"git-editor on ubuntu-24.04: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on ubuntu-24.04: add a case",
		"git-editor on macos: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on macos: add a case",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}
