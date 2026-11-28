package files_test

import (
	"context"
	"io/fs"
	"os"
	"path/filepath"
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
	if _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n")); err != nil {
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
	if _, err := skillAt(home).Write(context.Background(), []byte("# spwn\n")); err != nil {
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

// invariant: a link at any name from the home to SKILL.md is refused and
// left as it is: what it links to, which a followed link would reach,
// keeps its bytes, and the other copy is written all the same.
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
			changed, err := skillAt(home).Write(context.Background(), []byte("# spwn\n"))
			refusedAsALink(t, err, link)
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
	_, err := skillAt(home).Write(context.Background(), []byte("# spwn\n"))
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
	_, err := swappedAfterTheFolders(home, swap).Write(context.Background(), []byte("# spwn\n"))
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
	if changed, err := skillAt(home).Write(context.Background(), []byte("# spwn\n")); err != nil || !changed {
		t.Fatalf("the write = %v, %v", changed, err)
	}
	if got, err := os.ReadFile(at); err != nil || string(got) != "# spwn\n" {
		t.Errorf("%s = %q, %v; want the skill whole", at, got, err)
	}
}
