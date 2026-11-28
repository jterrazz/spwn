package project

import (
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"syscall"
	"testing"

	"spwn.sh/packages/platform"
)

func skillsProject(t *testing.T, files map[string]string) (string, *platform.Tree) {
	t.Helper()
	root := t.TempDir()
	for rel, body := range files {
		at := filepath.Join(root, rel)
		if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(at, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	tree := platform.Within(root)
	t.Cleanup(func() { tree.Close() })
	return root, tree
}

func skillNames(skills []Skill) []string {
	names := []string{}
	for _, s := range skills {
		names = append(names, s.Name)
	}
	return names
}

func TestASkillIsOnlyWhatItsFrontMatterNames(t *testing.T) {
	root, tree := skillsProject(t, map[string]string{
		"skills/notes.md":             "# Notes\n",
		"skills/vendor/readme.txt":    "vendored\n",
		"skills/README.md":            "---\nname: readme\n---\n",
		"skills/broken.md":            "---\nname: [\n---\n",
		"skills/unnamed/SKILL.md":     "---\ndescription: no name\n---\n",
		"skills/docs/SKILL.md":        "Just prose.\n",
		"skills/review/SKILL.md":      "---\nname: review\ndescription: review\n---\nReview.\n",
		"skills/review/refs/a.md":     "a\n",
		"skills/quick.md":             "---\nname: quick\n---\nQuick.\n",
		"skills/.hidden/SKILL.md":     "---\nname: hidden\n---\n",
		"skills/vendor/lib/SKILL.md":  "---\nname: deep\n---\n",
		"skills/vendor/lib/other.txt": "x\n",
	})
	skills, err := LoadSkills(tree, filepath.Join(root, "skills"))
	if err != nil {
		t.Fatal(err)
	}
	if got := skillNames(skills); !reflect.DeepEqual(got, []string{"quick", "review"}) {
		t.Fatalf("skills = %v; want quick and review only", got)
	}
	want := map[string][]byte{
		"SKILL.md":  []byte("---\nname: review\ndescription: review\n---\nReview.\n"),
		"refs/a.md": []byte("a\n"),
	}
	if !reflect.DeepEqual(skills[1].Files, want) {
		t.Errorf("review = %q; want its files as they are", skills[1].Files)
	}
}

func TestAMissingSkillsFolderHoldsNoSkill(t *testing.T) {
	root, tree := skillsProject(t, map[string]string{"spwn.yaml": "version: 1\n"})
	if skills, err := LoadSkills(tree, filepath.Join(root, "skills")); err != nil || len(skills) != 0 {
		t.Fatalf("LoadSkills = %v, %v; want none", skills, err)
	}
}

func TestANamedSkillThatShipsWhatNoSkillMayIsRefusedNamingTheEntry(t *testing.T) {
	named := "---\nname: s\n---\n"
	cases := map[string]struct {
		make func(t *testing.T, root string)
		want string
	}{
		"a link": {
			make: func(t *testing.T, root string) {
				if err := os.Symlink(filepath.Join(root, "skills", "s", "SKILL.md"), filepath.Join(root, "skills", "s", "twin.md")); err != nil {
					t.Fatal(err)
				}
			},
			want: "project.skill-refused: skills/s/twin.md is a link, which a skill never ships",
		},
		"a FIFO": {
			make: func(t *testing.T, root string) {
				if err := syscall.Mkfifo(filepath.Join(root, "skills", "s", "pipe"), 0o644); err != nil {
					t.Fatal(err)
				}
			},
			want: "project.skill-refused: skills/s/pipe is neither a file nor a folder",
		},
		"too many entries": {
			make: func(t *testing.T, root string) {
				for i := range skillEntries {
					if err := os.WriteFile(filepath.Join(root, "skills", "s", "f"+strings.Repeat("x", i)), nil, 0o644); err != nil {
						t.Fatal(err)
					}
				}
			},
			want: "project.skill-refused: skills/s ships more than 64 entries",
		},
		"a file too large": {
			make: func(t *testing.T, root string) {
				if err := os.WriteFile(filepath.Join(root, "skills", "s", "big.md"), make([]byte, skillFileSize+1), 0o644); err != nil {
					t.Fatal(err)
				}
			},
			want: "project.skill-refused: skills/s/big.md holds more than 262144 bytes",
		},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			root, tree := skillsProject(t, map[string]string{"skills/s/SKILL.md": named})
			c.make(t, root)
			_, err := LoadSkills(tree, filepath.Join(root, "skills"))
			var refused *SkillError
			if !errors.As(err, &refused) || err.Error() != c.want {
				t.Fatalf("LoadSkills = %v; want %q", err, c.want)
			}
		})
	}
}

func TestAFileAtASkillsBoundIsShippedAndOnePastItIsToldByOneByteNeverReadWhole(t *testing.T) {
	sized := func(name string, n int) string {
		front := "---\nname: " + name + "\n---\n"
		return front + strings.Repeat("x", n-len(front))
	}
	root, tree := skillsProject(t, map[string]string{
		"skills/s/SKILL.md": sized("s", skillFileSize),
		"skills/s/at.md":    strings.Repeat("x", skillFileSize),
		"skills/bare.md":    sized("bare", skillFileSize),
	})
	dir := filepath.Join(root, "skills")
	write := func(rel, body string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, rel), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	names := func() []string {
		t.Helper()
		skills, err := LoadSkills(tree, dir)
		if err != nil {
			t.Fatalf("LoadSkills = %v", err)
		}
		return skillNames(skills)
	}

	skills, err := LoadSkills(tree, dir)
	if err != nil || !reflect.DeepEqual(skillNames(skills), []string{"bare", "s"}) {
		t.Fatalf("LoadSkills = %v, %v; want bare and s, each file exactly at the bound", skillNames(skills), err)
	}
	if got := []int{len(skills[0].Files[SkillEntry]), len(skills[1].Files[SkillEntry]), len(skills[1].Files["at.md"])}; !reflect.DeepEqual(got, []int{skillFileSize, skillFileSize, skillFileSize}) {
		t.Errorf("sizes shipped = %v; want %d each", got, skillFileSize)
	}

	write("s/at.md", strings.Repeat("x", skillFileSize+1))
	if _, err := LoadSkills(tree, dir); err == nil || err.Error() != "project.skill-refused: skills/s/at.md holds more than 262144 bytes" {
		t.Errorf("one byte past the bound in a shipped file: LoadSkills = %v; want it refused by name", err)
	}
	write("s/at.md", "x")

	write("s/SKILL.md", sized("s", skillFileSize+1))
	if got := names(); !reflect.DeepEqual(got, []string{"bare"}) {
		t.Errorf("one byte past the bound in SKILL.md: skills = %v; want the folder passed over", got)
	}
	write("s/SKILL.md", sized("s", skillFileSize))

	write("bare.md", sized("bare", skillFileSize+1))
	if got := names(); !reflect.DeepEqual(got, []string{"s"}) {
		t.Errorf("one byte past the bound in a bare file: skills = %v; want it passed over", got)
	}

	write("s/huge.bin", "")
	for _, rel := range []string{"s/huge.bin", "s/SKILL.md", "bare.md"} {
		if err := os.Truncate(filepath.Join(dir, rel), 1<<30); err != nil {
			t.Fatal(err)
		}
		var before, after runtime.MemStats
		runtime.ReadMemStats(&before)
		_, err := LoadSkills(tree, dir)
		runtime.ReadMemStats(&after)
		if read := after.TotalAlloc - before.TotalAlloc; read > 16<<20 {
			t.Errorf("%s of 1 GiB: LoadSkills (%v) allocated %d bytes; want it told past the bound without being read whole", rel, err, read)
		}
		if rel == "s/huge.bin" {
			if err == nil || err.Error() != "project.skill-refused: skills/s/huge.bin holds more than 262144 bytes" {
				t.Errorf("a 1 GiB file in a skill: LoadSkills = %v; want it refused by name", err)
			}
			if err := os.Remove(filepath.Join(dir, rel)); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func TestALinkOrAFIFOAtTheTopOfTheSkillsFolderIsNoSkill(t *testing.T) {
	root, tree := skillsProject(t, map[string]string{"elsewhere/SKILL.md": "---\nname: away\n---\n"})
	if err := os.MkdirAll(filepath.Join(root, "skills"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(root, "elsewhere"), filepath.Join(root, "skills", "away")); err != nil {
		t.Fatal(err)
	}
	if err := syscall.Mkfifo(filepath.Join(root, "skills", "pipe.md"), 0o644); err != nil {
		t.Fatal(err)
	}
	if skills, err := LoadSkills(tree, filepath.Join(root, "skills")); err != nil || len(skills) != 0 {
		t.Fatalf("LoadSkills = %v, %v; want none, in silence", skillNames(skills), err)
	}
}
