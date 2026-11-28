package files_test

import (
	"context"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"golang.org/x/sys/unix"

	"github.com/jterrazz/studio-station/apps/engine/machinefile/adapter/files"
	"github.com/jterrazz/studio-station/apps/engine/platform/local"
)

// value: the account the root harness makes for this test alone, with a
// scratch home; no other test, and no real account, is ever its subject.
const scratch = "station-skill-scratch"

// value: the HOME a run under sudo is handed here: no such folder, so a
// run that falls back to root's home could write nothing real.
const rootHome = "/nonexistent-station-root-home"

func underSudo(vars ...string) local.System {
	return local.NewSearching(append([]string{"HOME=" + rootHome}, vars...), nil, nil, nil, local.Search{}, local.Invoking{User: "SUDO_USER", UID: "SUDO_UID", GID: "SUDO_GID"})
}

// invariant: at euid 0 for the account sudo names (scratch, made by the
// root harness), every folder and the file the skill makes in that
// account's home are the account's, folders 0755 and the file 0644; a
// skills folder linked out of the home and a SKILL.md hard linked to a
// root file are refused with nothing written through them; a SUDO_UID or
// SUDO_GID other than the account's gives no invoker, so the run is
// root's in root's home and nothing in the account's home is another
// uid's. The ordinary suites run as a user and skip it.
func TestAtEuidZeroTheSkillIsTheInvokersAndWhatIsPlantedIsRefused(t *testing.T) {
	if local.Self().UID != 0 {
		t.Skip("euid 0 only: run by the root harness, see docs/reference/apps-and-skills.md")
	}
	sys := underSudo("SUDO_USER=" + scratch)
	home, owner := sys.Env.Home(), sys.HomeOwner()
	if home == rootHome {
		t.Skip("no account " + scratch + ": run by the root harness")
	}
	if owner.UID == 0 || owner.GID == 0 {
		t.Fatalf("the invoker %s is %+v; want the account's own uid and gid", scratch, owner)
	}
	t.Run("what it makes is the account's", func(t *testing.T) {
		if _, _, err := files.NewSkill(local.Beneath{}, home, owner, skillFiles()...).Write(context.Background(), []byte("# spwn\n")); err != nil {
			t.Fatal(err)
		}
		for _, copyAt := range []string{".agents", ".claude"} {
			for rel, want := range map[string]fs.FileMode{copyAt: fs.ModeDir | 0o755, copyAt + "/skills": fs.ModeDir | 0o755, copyAt + "/skills/spwn": fs.ModeDir | 0o755, copyAt + "/skills/spwn/SKILL.md": 0o644} {
				if e, err := (local.Beneath{}).Lstat(home, rel); err != nil || e.Mode != want || e.Owner != owner {
					t.Errorf("%s = %+v, %v; want %v, %+v", rel, e, err, want, owner)
				}
			}
		}
	})
	t.Run("a skills folder linked out of the home is refused", func(t *testing.T) {
		at := filepath.Join(home, "linked")
		outside := t.TempDir()
		if err := os.MkdirAll(filepath.Join(at, ".claude"), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := sys.FS.Symlink(outside, filepath.Join(at, ".claude", "skills")); err != nil {
			t.Fatal(err)
		}
		_, _, err := files.NewSkill(local.Beneath{}, at, owner, skillFiles()...).Write(context.Background(), []byte("# spwn\n"))
		refusedAsALink(t, err, filepath.Join(at, ".claude", "skills"))
		if there, err := os.ReadDir(outside); err != nil || len(there) != 0 {
			t.Errorf("outside the home: %v, %v; want nothing written there", there, err)
		}
	})
	t.Run("a SKILL.md hard linked to a root file is refused", func(t *testing.T) {
		at := filepath.Join(home, "hard")
		rootFile := filepath.Join(t.TempDir(), "root.md")
		if err := os.WriteFile(rootFile, []byte("# root\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		skill := filepath.Join(at, ".claude", "skills", "spwn", "SKILL.md")
		if err := os.MkdirAll(filepath.Dir(skill), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := unix.Link(rootFile, skill); err != nil {
			t.Fatal(err)
		}
		_, _, err := files.NewSkill(local.Beneath{}, at, owner, skillFiles()...).Write(context.Background(), []byte("# spwn\n"))
		if err == nil || !strings.Contains(err.Error(), skill+": has another name, a hard link") {
			t.Errorf("the write = %v; want %s refused as a hard link", err, skill)
		}
		e, err := (local.Beneath{}).Lstat(filepath.Dir(rootFile), filepath.Base(rootFile))
		if got := content(t, rootFile); got != "# root\n" || err != nil || e.Owner != (local.Owner{}) || e.Mode != 0o600 {
			t.Errorf("the root file = %q, %+v, %v; want it untouched, root's at 0600", got, e, err)
		}
	})
	for name, vars := range map[string][]string{
		"SUDO_UID 0":           {"SUDO_UID=0"},
		"SUDO_UID a third uid": {"SUDO_UID=" + strconv.Itoa(owner.UID+1)},
		"SUDO_GID a third gid": {"SUDO_GID=" + strconv.Itoa(owner.GID+1)},
	} {
		t.Run(name, func(t *testing.T) {
			forged := underSudo(append([]string{"SUDO_USER=" + scratch}, vars...)...)
			if got := forged.Env.Home(); got == home || forged.HomeOwner() != local.Self() {
				t.Errorf("%s: home %q, owner %+v; want no invoker: root's home, root's run", name, got, forged.HomeOwner())
			}
		})
	}
}
