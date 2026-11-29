package files_test

import (
	"context"
	"flag"
	"fmt"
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
	return local.NewSearching(append([]string{"HOME=" + rootHome}, vars...), nil, nil, nil, local.Search{}, local.Invoking{User: "SUDO_USER", UID: "SUDO_UID"})
}

// invariant: at euid 0 for the account sudo names (scratch, made by the
// root harness, which hands its passwd uid, gid and home, then the
// variables sudo set: under sg, SUDO_GID is another group's), every folder and the file the skill makes in that account's home are
// the account's uid and its passwd group, folders 0755 and the file 0644;
// a skills folder linked out of the home and a SKILL.md hard linked to a
// root file are refused with nothing written through them; a SUDO_UID
// absent, 0 or another account's gives no invoker, the run root's and
// said unclaimed. The ordinary suites run as a user and skip it.
func TestAtEuidZeroTheSkillIsTheInvokersAndWhatIsPlantedIsRefused(t *testing.T) {
	if local.Self().UID != 0 {
		t.Skip("euid 0 only: run by specs/machine/linux/skill-as-root.sh, see docs/reference/apps-and-skills.md")
	}
	args := flag.Args()
	var uid, gid int
	var want string
	if len(args) == 0 {
		t.Skip("no account " + scratch + " handed: run by specs/machine/linux/skill-as-root.sh")
	}
	if _, err := fmt.Sscanf(args[0], "account=%d:%d:%s", &uid, &gid, &want); err != nil {
		t.Fatalf("the harness hands account=<uid>:<gid>:<home> first, then what sudo set: %q, %v", args, err)
	}
	t.Logf("as sudo set: %q", args[1:])
	sys := underSudo(args[1:]...)
	home, owner := sys.Env.Home(), sys.HomeOwner()
	if home != want || owner != (local.Owner{UID: uid, GID: gid}) {
		t.Fatalf("the invoker is %q, %+v; want %s's home %q, %d:%d, its passwd group whatever SUDO_GID says", home, owner, scratch, want, uid, gid)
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
		"no SUDO_UID":          {},
		"SUDO_UID 0":           {"SUDO_UID=0"},
		"SUDO_UID a third uid": {"SUDO_UID=" + strconv.Itoa(owner.UID+1)},
	} {
		t.Run(name, func(t *testing.T) {
			unclaimed := underSudo(append([]string{"SUDO_USER=" + scratch}, vars...)...)
			if got := unclaimed.Env.Home(); got == home || unclaimed.HomeOwner() != local.Self() || unclaimed.Unclaimed() != scratch {
				t.Errorf("%s: home %q, owner %+v, unclaimed %q; want no invoker: root's home, root's run, said", name, got, unclaimed.HomeOwner(), unclaimed.Unclaimed())
			}
		})
	}
	t.Run("SUDO_GID another group's keeps the invoker", func(t *testing.T) {
		sg := underSudo("SUDO_USER="+scratch, "SUDO_UID="+strconv.Itoa(uid), "SUDO_GID="+strconv.Itoa(owner.GID+1))
		if sg.Env.Home() != home || sg.HomeOwner() != owner {
			t.Errorf("home %q, owner %+v; want %q, %+v", sg.Env.Home(), sg.HomeOwner(), home, owner)
		}
	})
}
