package files_test

import (
	"context"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"golang.org/x/sys/unix"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/adapter/files"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract"
	"github.com/jterrazz/studio-station/apps/engine/machinefile/contract/contracttest"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

func skillFiles() []string {
	return []string{".agents/skills/spwn/SKILL.md", ".claude/skills/spwn/SKILL.md"}
}

func skillAt(home string) files.Skill {
	return files.NewSkill(local.Beneath{}, home, local.Self(), skillFiles()...)
}

// value: the system's folders, but swap run once the folders of a copy
// are made, before its file is written.
type swapping struct {
	local.Beneath
	swap func()
}

func (s swapping) Folders(base, rel string, perm fs.FileMode, o local.Owner) error {
	err := s.Beneath.Folders(base, rel, perm, o)
	s.swap()
	return err
}

func swappedAfterTheFolders(home string, swap func()) files.Skill {
	return files.NewSkill(swapping{swap: swap}, home, local.Self(), skillFiles()...)
}

func TestTheSpwnSkillFilesKeepTheSkill(t *testing.T) {
	contracttest.Skill(t, func(t *testing.T) contract.Skill { return skillAt(t.TempDir()) })
}

func TestTheSpwnSkillLandsInEveryAgentsFolder(t *testing.T) {
	home := t.TempDir()
	if _, _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n")); err != nil {
		t.Fatal(err)
	}
	for _, at := range []string{".agents/skills/spwn/SKILL.md", ".claude/skills/spwn/SKILL.md"} {
		if got, err := os.ReadFile(filepath.Join(home, at)); err != nil || string(got) != "# spwn\n" {
			t.Errorf("%s = %q, %v", at, got, err)
		}
	}
}

func TestWhatTheSkillMakesIsTheOwnersAtItsModes(t *testing.T) {
	home := t.TempDir()
	if _, _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n")); err != nil {
		t.Fatal(err)
	}
	for rel, want := range map[string]fs.FileMode{".claude": fs.ModeDir | 0o755, ".claude/skills/spwn": fs.ModeDir | 0o755, ".claude/skills/spwn/SKILL.md": 0o644} {
		if e, err := (local.Beneath{}).Lstat(home, rel); err != nil || e.Mode != want || e.Owner != local.Self() {
			t.Errorf("%s = %+v, %v; want %v, %+v", rel, e, err, want, local.Self())
		}
	}
}

func refusedAsALink(t *testing.T, err error, at string) {
	t.Helper()
	if err == nil || !strings.Contains(err.Error(), at+": is a link") {
		t.Errorf("the write = %v; want %s refused as a link", err, at)
	}
}

func put(t *testing.T, at, data string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(at), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(at, []byte(data), 0o600); err != nil {
		t.Fatal(err)
	}
}

func content(t *testing.T, at string) string {
	t.Helper()
	got, err := os.ReadFile(at)
	if err != nil {
		return ""
	}
	return string(got)
}

// invariant: a link at any name from the home to SKILL.md is left as it
// is: what it links to, which a followed link would reach, keeps its
// bytes, and the other copy is written all the same. A `spwn` folder that
// is a link is the owner's on purpose, that copy left and named, no
// failure; a link at any other name is refused.
func TestALinkAnywhereFromTheHomeToTheSkillIsRefusedAndWhatItLinksToUntouched(t *testing.T) {
	const skill = ".claude/skills/spwn/SKILL.md"
	for _, linked := range []string{".claude", ".claude/skills", ".claude/skills/spwn", skill} {
		t.Run(linked, func(t *testing.T) {
			home := t.TempDir()
			fsys := local.New(nil, nil, nil, nil).FS
			elsewhere := filepath.Join(home, "elsewhere")
			reached := elsewhere
			if linked != skill {
				reached = filepath.Join(elsewhere, strings.TrimPrefix(skill, linked+"/"))
			}
			put(t, reached, "# mine\n")
			link := filepath.Join(home, linked)
			if err := os.MkdirAll(filepath.Dir(link), 0o750); err != nil {
				t.Fatal(err)
			}
			if err := fsys.Symlink(elsewhere, link); err != nil {
				t.Fatal(err)
			}
			changed, left, err := skillAt(home).Write(context.Background(), []byte("# spwn\n"))
			if linked == ".claude/skills/spwn" {
				if err != nil || !slices.Equal(left, []string{"~/.claude/skills/spwn to " + elsewhere}) {
					t.Errorf("a spwn folder that is a link: left %q, %v; want it left and named, no failure", left, err)
				}
			} else {
				refusedAsALink(t, err, link)
				if len(left) != 0 {
					t.Errorf("a link at %s is named left %q; want it a failure alone", linked, left)
				}
			}
			if got := content(t, reached); got != "# mine\n" {
				t.Errorf("what the link reaches = %q; want it untouched", got)
			}
			if target, err := fsys.Readlink(link); err != nil || target != elsewhere {
				t.Errorf("the link is now %q, %v; want it kept to %s", target, err, elsewhere)
			}
			if got := content(t, filepath.Join(home, ".agents", "skills", "spwn", "SKILL.md")); got != "# spwn\n" || !changed {
				t.Errorf("the other copy = %q, changed %v; want it written all the same", got, changed)
			}
		})
	}
}

// invariant: a SKILL.md with another name, a hard link, is refused: the
// file it shares its bytes with keeps them.
func TestAHardLinkedSkillFileIsRefusedAndItsOtherNameUntouched(t *testing.T) {
	home := t.TempDir()
	other := filepath.Join(home, "notes.md")
	put(t, other, "# mine\n")
	at := filepath.Join(home, ".claude", "skills", "spwn", "SKILL.md")
	if err := os.MkdirAll(filepath.Dir(at), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := unix.Link(other, at); err != nil {
		t.Fatal(err)
	}
	_, _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n"))
	if err == nil || !strings.Contains(err.Error(), at+": has another name, a hard link") {
		t.Errorf("the write = %v; want %s refused as a hard link", err, at)
	}
	if got := content(t, other); got != "# mine\n" {
		t.Errorf("the other name = %q; want it untouched", got)
	}
	if got := content(t, filepath.Join(home, ".agents", "skills", "spwn", "SKILL.md")); got != "# spwn\n" {
		t.Errorf("the other copy = %q; want it written all the same", got)
	}
}

// invariant: a run under sudo that could not act for the account writes
// no copy, and its refusal names the path and the account.
func TestAnUnclaimedSudoRunWritesNoCopyAndNamesWhere(t *testing.T) {
	home := t.TempDir()
	_, _, err := skillAt(home).Unclaimed("jterrazz").Write(context.Background(), []byte("# spwn\n"))
	if err == nil || !strings.Contains(err.Error(), filepath.Join(home, ".agents", "skills", "spwn", "SKILL.md")) || !strings.Contains(err.Error(), "jterrazz") {
		t.Errorf("Write = %v; want a refusal naming the path and the account", err)
	}
	if made, _ := os.ReadDir(home); len(made) != 0 {
		t.Errorf("the home holds %d entries; want none", len(made))
	}
}

// invariant: a `spwn` folder linked to a target that holds a newline or a
// character that draws nothing names it quoted, so the line it lands on
// stays one line and shows what is there.
func TestALeftLinksTargetThatDrawsNothingIsQuoted(t *testing.T) {
	home := t.TempDir()
	fsys := local.New(nil, nil, nil, nil).FS
	if err := os.MkdirAll(filepath.Join(home, ".claude", "skills"), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := fsys.Symlink("/x\n# planted\t", filepath.Join(home, ".claude", "skills", "spwn")); err != nil {
		t.Fatal(err)
	}
	_, left, err := skillAt(home).Write(context.Background(), []byte("# spwn\n"))
	if want := []string{`~/.claude/skills/spwn to "/x\n# planted\t"`}; err != nil || !slices.Equal(left, want) {
		t.Errorf("left %q, %v; want %q", left, err, want)
	}
}

// invariant: two copies refused for two reasons say both on the first line,
// the one a run keeps as why; two refused for one reason say it once.
func TestTwoCopiesRefusedForTwoReasonsSayBothAndForOneReasonOnce(t *testing.T) {
	home := t.TempDir()
	fsys := local.New(nil, nil, nil, nil).FS
	other := filepath.Join(home, "notes.md")
	put(t, other, "# mine\n")
	hard := filepath.Join(home, ".agents", "skills", "spwn", "SKILL.md")
	if err := os.MkdirAll(filepath.Dir(hard), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := unix.Link(other, hard); err != nil {
		t.Fatal(err)
	}
	linked := filepath.Join(home, ".claude")
	if err := fsys.Symlink(filepath.Join(home, "elsewhere"), linked); err != nil {
		t.Fatal(err)
	}
	_, _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n"))
	first, _, _ := strings.Cut(fmt.Sprint(err), "\n")
	if !strings.Contains(first, hard+": has another name, a hard link") || !strings.Contains(first, linked+": is a link") {
		t.Errorf("the write's first line = %q; want both refusals said", first)
	}
	again := t.TempDir()
	for _, f := range skillFiles() {
		if made := os.MkdirAll(filepath.Join(again, filepath.Dir(f)), 0o750); made != nil {
			t.Fatal(made)
		}
		if linked := fsys.Symlink(filepath.Join(again, "elsewhere"), filepath.Join(again, f)); linked != nil {
			t.Fatal(linked)
		}
	}
	_, _, err = skillAt(again).Write(context.Background(), []byte("# spwn\n"))
	if got := strings.Count(fmt.Sprint(err), "is a link"); got != 1 {
		t.Errorf("two copies refused as links = %v; want the reason said once", err)
	}
}

// invariant: a skills folder swapped for a link once the folders are
// made, between any check and the write, is refused: the skill never
// lands where the link leads.
func TestASkillsFolderSwappedForALinkBeforeTheWriteIsRefused(t *testing.T) {
	home := t.TempDir()
	fsys := local.New(nil, nil, nil, nil).FS
	elsewhere := filepath.Join(home, "elsewhere")
	put(t, filepath.Join(elsewhere, "spwn", "SKILL.md"), "# mine\n")
	skills := filepath.Join(home, ".agents", "skills")
	swapped := false
	swap := func() {
		if swapped {
			return
		}
		swapped = true
		if err := fsys.Rename(skills, filepath.Join(home, "moved")); err != nil {
			t.Fatal(err)
		}
		if err := fsys.Symlink(elsewhere, skills); err != nil {
			t.Fatal(err)
		}
	}
	_, _, err := swappedAfterTheFolders(home, swap).Write(context.Background(), []byte("# spwn\n"))
	refusedAsALink(t, err, skills)
	if got := content(t, filepath.Join(elsewhere, "spwn", "SKILL.md")); got != "# mine\n" {
		t.Errorf("the skill landed where the swapped link leads: %q", got)
	}
	if got := content(t, filepath.Join(home, ".claude", "skills", "spwn", "SKILL.md")); got != "# spwn\n" {
		t.Errorf("the other copy = %q; want it written all the same", got)
	}
}

func TestAHandWrittenSkillFileIsOverwritten(t *testing.T) {
	home := t.TempDir()
	at := filepath.Join(home, ".agents", "skills", "spwn", "SKILL.md")
	if err := os.MkdirAll(filepath.Dir(at), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(at, []byte("# my notes\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if changed, _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n")); err != nil || !changed {
		t.Fatalf("the write = %v, %v", changed, err)
	}
	if got, err := os.ReadFile(at); err != nil || string(got) != "# spwn\n" {
		t.Errorf("%s = %q, %v; want the skill whole", at, got, err)
	}
}
