package effecttest

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/kernel/step"
	"spwn.sh/core/plugin"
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

func global(does string, run ...string) plugin.Step {
	return plugin.Writes(does, run, ".gitconfig")
}

var (
	setEditor   = global("open vi", "git", "config", "--global", "core.editor", "vi")
	unsetEditor = global("open the default", "git", "config", "--global", "--unset-all", "core.editor")
	unsetPager  = global("page with the default", "git", "config", "--global", "--unset-all", "core.pager")
)

func TestAnEffectWhoseUndoTakesBackWhatItSetIsProved(t *testing.T) {
	if got := check(editor([]plugin.Step{setEditor}, unsetEditor), "vi"); len(got) > 0 {
		t.Errorf("got %q", got)
	}
}

func TestAnEffectThatLeavesAKeyBehindIsRefusedOnEachSystem(t *testing.T) {
	setPager := global("page with less", "git", "config", "--global", "core.pager", "less")
	got := check(editor([]plugin.Step{setEditor, setPager}, unsetEditor), "vi")
	want := []string{
		"git-editor on ubuntu-24.04: set \"vi\" then undo leaves git: core.pager=less, where a fresh machine had git: nothing",
		"git-editor on ubuntu-24.04, on the ground git/included: set \"vi\" then undo leaves git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false, core.pager=less, where it had git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false",
		"git-editor on ubuntu-24.04, on the ground git/signed: set \"vi\" then undo leaves git: gpg.format=ssh, commit.gpgsign=true, core.pager=less, where it had git: gpg.format=ssh, commit.gpgsign=true",
		"git-editor on macos: set \"vi\" then undo leaves git: core.pager=less, where a fresh machine had git: nothing",
		"git-editor on macos, on the ground git/included: set \"vi\" then undo leaves git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false, core.pager=less, where it had git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false",
		"git-editor on macos, on the ground git/signed: set \"vi\" then undo leaves git: gpg.format=ssh, commit.gpgsign=true, core.pager=less, where it had git: gpg.format=ssh, commit.gpgsign=true",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

func TestAnUndoThatTakesWhatTheMachineAlreadyHeldIsRefusedOnThatGround(t *testing.T) {
	signing := plugin.Effect{
		Name:    "git-signing",
		Summary: "Whether the machine signs its commits.",
		Set: func(string) ([]plugin.Step, error) {
			return []plugin.Step{
				global("sign with ssh", "git", "config", "--global", "gpg.format", "ssh"),
				global("sign every commit", "git", "config", "--global", "commit.gpgsign", "true"),
			}, nil
		},
		Undo: []plugin.Step{
			global("sign as git does by default", "git", "config", "--global", "--unset-all", "commit.gpgsign"),
			global("sign with the default format", "git", "config", "--global", "--unset-all", "gpg.format"),
		},
	}
	got := check(signing, "on")
	want := []string{
		"git-signing on ubuntu-24.04, on the ground git/included: set \"on\" then undo leaves git: include.path=.gitconfig.local, where it had git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false",
		"git-signing on ubuntu-24.04, on the ground git/signed: set \"on\" then undo leaves git: nothing, where it had git: gpg.format=ssh, commit.gpgsign=true",
		"git-signing on macos, on the ground git/included: set \"on\" then undo leaves git: include.path=.gitconfig.local, where it had git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false",
		"git-signing on macos, on the ground git/signed: set \"on\" then undo leaves git: nothing, where it had git: gpg.format=ssh, commit.gpgsign=true",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

func TestAnUndoThatLeavesAFileGitNoLongerReadsIsRefused(t *testing.T) {
	signing := plugin.Effect{
		Name:    "git-signing",
		Summary: "Whether the machine signs its commits.",
		Set: func(string) ([]plugin.Step, error) {
			return []plugin.Step{
				plugin.Writes("make its folder", []string{"mkdir", "-p", ".config/git"}),
				plugin.Writes("sign every commit", []string{"git", "config", "--file", ".config/git/spwn-signing", "commit.gpgsign", "true"}, ".config/git/spwn-signing"),
				global("read the signing", "git", "config", "--global", "--add", "include.path", ".config/git/spwn-signing"),
			}, nil
		},
		Undo: []plugin.Step{
			global("stop reading the signing", "git", "config", "--global", "--fixed-value", "--unset-all", "include.path", ".config/git/spwn-signing"),
		},
	}
	got := check(signing, "on")
	want := []string{
		"git-signing on ubuntu-24.04: set \"on\" then undo leaves the file /home/admin/.config/git/spwn-signing, which was not there",
		"git-signing on ubuntu-24.04, on the ground git/included: set \"on\" then undo leaves the file /home/admin/.config/git/spwn-signing, which was not there",
		"git-signing on ubuntu-24.04, on the ground git/signed: set \"on\" then undo leaves the file /home/admin/.config/git/spwn-signing, which was not there",
		"git-signing on macos: set \"on\" then undo leaves the file /Users/admin/.config/git/spwn-signing, which was not there",
		"git-signing on macos, on the ground git/included: set \"on\" then undo leaves the file /Users/admin/.config/git/spwn-signing, which was not there",
		"git-signing on macos, on the ground git/signed: set \"on\" then undo leaves the file /Users/admin/.config/git/spwn-signing, which was not there",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

// invariant: the files a value and its undo change are a part of those their steps say: one that writes a file of its
// own and says another is refused for it, once per system and ground, though its undo takes everything back; said, it
// is proved.
func TestAFileNoStepOfTheEffectSaysIsRefused(t *testing.T) {
	own := ".config/git/spwn-editor"
	writing := func(says string) plugin.Effect {
		return plugin.Effect{
			Name:    "git-editor",
			Summary: "The editor git opens.",
			Set: func(string) ([]plugin.Step, error) {
				return []plugin.Step{
					plugin.Writes("make its folder", []string{"mkdir", "-p", ".config/git"}),
					plugin.Writes("open vi", []string{"git", "config", "--file", own, "core.editor", "vi"}, says),
				}, nil
			},
			Undo: []plugin.Step{plugin.Writes("remove its file", []string{"rm", "-f", own}, says)},
		}
	}
	got := check(writing(".gitconfig"), "vi")
	var want []string
	for _, where := range []string{
		"ubuntu-24.04", "ubuntu-24.04, on the ground git/included", "ubuntu-24.04, on the ground git/signed", "ubuntu-24.04, on the ground rm/held",
		"macos", "macos, on the ground git/included", "macos, on the ground git/signed", "macos, on the ground rm/held",
	} {
		want = append(want, "git-editor on "+where+": set \"vi\" or its undo changes the file .config/git/spwn-editor, which the effect does not declare")
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
	if got := check(writing(own), "vi"); len(got) > 0 {
		t.Errorf("with the file said: got %q", got)
	}
}

// invariant: a step of an effect that cannot say its writes is refused before anything runs, with its place.
func TestAStepOfAnEffectThatCannotSayItsWritesIsRefused(t *testing.T) {
	blind := step.WritesUnknown("run a script", []string{"git", "config", "--global", "core.editor", "vi"}, "a script")
	got := check(editor([]plugin.Step{setEditor, blind}, unsetEditor), "vi")
	want := []string{
		"git-editor on ubuntu-24.04: set \"vi\", step 2 (run a script): it cannot say what it writes (a script), and a step of an effect says every file it changes",
		"git-editor on macos: set \"vi\", step 2 (run a script): it cannot say what it writes (a script), and a step of an effect says every file it changes",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

// invariant: a set killed after a step and set again must leave the machine as one whole set does, so the undo
// that follows takes it back whole; a set whose step adds what is already there does not.
func TestASetStoppedPartWayThatTheNextDoesNotFinishIsRefused(t *testing.T) {
	adding := editor([]plugin.Step{
		global("read its own file", "git", "config", "--global", "--add", "include.path", ".config/git/spwn-editor"),
		setEditor,
	}, unsetEditor, global("stop reading its own file", "git", "config", "--global", "--fixed-value", "--unset-all", "include.path", ".config/git/spwn-editor"))
	got := check(adding, "vi")
	twice, once := "include.path=.config/git/spwn-editor, include.path=.config/git/spwn-editor, core.editor=vi", "include.path=.config/git/spwn-editor, core.editor=vi"
	first := "git-editor on ubuntu-24.04: set \"vi\" stopped after step 1 then set again leaves git: " + twice + ", where a whole set leaves git: " + once
	if len(got) != 6 || got[0] != first {
		t.Errorf("got %q\nwant 6 findings, the first %q", got, first)
	}
}

func TestAStepThatFailsAndAValueRefusedAreSaid(t *testing.T) {
	got := check(editor([]plugin.Step{setEditor}, unsetEditor, unsetPager), "vi", "emacs")
	want := []string{
		"git-editor on ubuntu-24.04: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case",
		"git-editor on ubuntu-24.04, on the ground git/included: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case",
		"git-editor on ubuntu-24.04, on the ground git/signed: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case",
		"git-editor on ubuntu-24.04: \"emacs\" is refused: it is `vi`",
		"git-editor on macos: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case",
		"git-editor on macos, on the ground git/included: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case",
		"git-editor on macos, on the ground git/signed: undo \"vi\", step 2 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case",
		"git-editor on macos: \"emacs\" is refused: it is `vi`",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

const editorManifest = "kind: plugin\nsummary: 'The editor git opens.'\nsettings:\n    - name: git-editor\n      summary: 'The editor.'\n      values: [vi]\n      effect: true\n"

func TestAManifestRunsEachEffectItSaysWithEachValueItTakes(t *testing.T) {
	if err := Run([]plugin.Effect{editor([]plugin.Step{setEditor}, unsetEditor)})([]byte(editorManifest)); err != nil {
		t.Errorf("the manifest: %v", err)
	}
	if err := Run(nil)([]byte(editorManifest)); err == nil || err.Error() != "the setting git-editor has an effect, and no effect has its name" {
		t.Errorf("with no effect named so: got %v", err)
	}
	leaving := []plugin.Effect{editor([]plugin.Step{setEditor}, unsetPager)}
	want := "git-editor on ubuntu-24.04: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case; " +
		"git-editor on ubuntu-24.04: set \"vi\" then undo leaves git: core.editor=vi, where a fresh machine had git: nothing; " +
		"git-editor on ubuntu-24.04, on the ground git/included: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case; " +
		"git-editor on ubuntu-24.04, on the ground git/included: set \"vi\" then undo leaves git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false, core.editor=vi, where it had git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false; " +
		"git-editor on ubuntu-24.04, on the ground git/signed: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on ubuntu-24.04: add a case; " +
		"git-editor on ubuntu-24.04, on the ground git/signed: set \"vi\" then undo leaves git: gpg.format=ssh, commit.gpgsign=true, core.editor=vi, where it had git: gpg.format=ssh, commit.gpgsign=true; " +
		"git-editor on macos: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case; " +
		"git-editor on macos: set \"vi\" then undo leaves git: core.editor=vi, where a fresh machine had git: nothing; " +
		"git-editor on macos, on the ground git/included: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case; " +
		"git-editor on macos, on the ground git/included: set \"vi\" then undo leaves git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false, core.editor=vi, where it had git: include.path=.gitconfig.local, gpg.format=openpgp, commit.gpgsign=false; " +
		"git-editor on macos, on the ground git/signed: undo \"vi\", step 1 (page with the default): nobody has proven what `git config --global --unset-all core.pager` answers on macos: add a case; " +
		"git-editor on macos, on the ground git/signed: set \"vi\" then undo leaves git: gpg.format=ssh, commit.gpgsign=true, core.editor=vi, where it had git: gpg.format=ssh, commit.gpgsign=true"
	if err := Run(leaving)([]byte(editorManifest)); err == nil || err.Error() != want {
		t.Errorf("an effect that leaves a key: got %v", err)
	}
}

func TestAStepThatExitsOtherThanZeroIsSaidWithItsExit(t *testing.T) {
	sectionless := global("page with less", "git", "config", "--global", "pager", "less")
	got := check(editor([]plugin.Step{setEditor, sectionless}, unsetEditor), "vi")
	want := []string{
		"git-editor on ubuntu-24.04: set \"vi\", step 2 (page with less): `git config --global pager less` exits 2",
		"git-editor on ubuntu-24.04, on the ground git/included: set \"vi\", step 2 (page with less): `git config --global pager less` exits 2",
		"git-editor on ubuntu-24.04, on the ground git/signed: set \"vi\", step 2 (page with less): `git config --global pager less` exits 2",
		"git-editor on macos: set \"vi\", step 2 (page with less): `git config --global pager less` exits 2",
		"git-editor on macos, on the ground git/included: set \"vi\", step 2 (page with less): `git config --global pager less` exits 2",
		"git-editor on macos, on the ground git/signed: set \"vi\", step 2 (page with less): `git config --global pager less` exits 2",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

func TestAStepNoClaimCoversIsSaidInItsWords(t *testing.T) {
	listed := plugin.Writes("list them", []string{"git", "config", "--list"})
	got := check(editor([]plugin.Step{setEditor, listed}, unsetEditor), "vi")
	want := []string{
		"git-editor on ubuntu-24.04: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on ubuntu-24.04: add a case",
		"git-editor on ubuntu-24.04, on the ground git/included: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on ubuntu-24.04: add a case",
		"git-editor on ubuntu-24.04, on the ground git/signed: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on ubuntu-24.04: add a case",
		"git-editor on macos: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on macos: add a case",
		"git-editor on macos, on the ground git/included: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on macos: add a case",
		"git-editor on macos, on the ground git/signed: set \"vi\", step 2 (list them): nobody has proven what `git config --list` answers on macos: add a case",
	}
	if !slices.Equal(got, want) {
		t.Errorf("got %q\nwant %q", got, want)
	}
}

// invariant: a step that claims root is an admin step only under a manifest whose app says `needs: sudo`; under any
// other, the manifest is refused with the step named.
func TestAStepThatClaimsRootWithoutNeedsSudoIsRefused(t *testing.T) {
	climbing := plugin.Writes("open vi as root", []string{"git", "config", "--system", "core.editor", "vi"}, "/etc/gitconfig").AsRoot()
	err := Run([]plugin.Effect{editor([]plugin.Step{climbing}, unsetEditor)})([]byte(editorManifest))
	if want := `git-editor: set "vi", step 1 (open vi as root) claims root, and the manifest does not say it needs the rights of an administrator`; err == nil || !strings.HasPrefix(err.Error(), want) {
		t.Errorf("got %v", err)
	}
	needing := plugin.Manifest{App: &plugin.App{Needs: []string{"sudo"}}}
	if got := vouched(needing, editor([]plugin.Step{climbing}, unsetEditor), "vi"); len(got) > 0 {
		t.Errorf("under a manifest that needs sudo: %q", got)
	}
}
