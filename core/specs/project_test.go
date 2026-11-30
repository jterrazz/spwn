package specs_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"spwn.sh/core"
	"spwn.sh/core/kernel/command"
	"spwn.sh/extensions/example"
)

// value: what a folder outside the project holds, a Machinefile the project must never read: its plan would say it.
const stolen = "example: stolen\n"

// value: a project beside a folder outside it, both made for the run; the project holds a Machinefile of its own.
func beside(t *testing.T) (bench, string) {
	t.Helper()
	on, outside := world(t), t.TempDir()
	lay(t, filepath.Join(on.world.Project, "Machinefile"), "example: ours\n")
	lay(t, filepath.Join(outside, "Machinefile"), stolen)
	lay(t, filepath.Join(outside, "conf", "Machinefile"), stolen)
	return on, outside
}

func lay(t *testing.T, at, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(at), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(at, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

// value: the program of the core composed once over a bench, told one command at a time.
func composed(t *testing.T, on bench) func(args ...string) (int, string, string) {
	t.Helper()
	composed, err := core.Over(on.source, on.clock, on.world, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	program := command.Program{Name: "spwn", Calls: composed.Calls}
	return func(args ...string) (int, string, string) {
		exit, answered, refused := program.Told(context.Background(), args)
		return int(exit), answered, refused
	}
}

// invariant: whatever the outside holds is the same bytes after the story.
func untouched(t *testing.T, outside string) {
	t.Helper()
	for _, name := range []string{"Machinefile", "conf/Machinefile"} {
		if data, err := os.ReadFile(filepath.Join(outside, name)); err != nil || string(data) != stolen {
			t.Errorf("%s outside is now %q, %v", name, data, err)
		}
	}
}

// invariant: a project's files are read below its folder alone. A file named by a path that climbs out or is
// absolute, a link out, a second name of a file outside, a name that differs from a link out by its case alone, a
// folder swapped for a link while it is read, and the folder of the project swapped for a link after the program
// started: each is refused in the words of the API, and nothing outside is read, so no plan says what it holds.
func TestAProjectStaysInsideItsFolder(t *testing.T) {
	const refused = "machinefile.unreadable: "
	for _, escape := range []struct {
		does string
		lay  func(t *testing.T, project, outside string) string
		says string
	}{
		{"a name that climbs out", func(t *testing.T, project, outside string) string {
			climbs, err := filepath.Rel(project, filepath.Join(outside, "Machinefile"))
			if err != nil || !strings.HasPrefix(climbs, "..") {
				t.Fatalf("the folder outside is not beside the project: %s, %v", climbs, err)
			}
			return climbs
		}, "system.outside"},
		{"an absolute name", func(_ *testing.T, _, outside string) string {
			return filepath.Join(outside, "Machinefile")
		}, "system.outside"},
		{"a link out", func(t *testing.T, project, outside string) string {
			if err := os.Symlink(filepath.Join(outside, "Machinefile"), filepath.Join(project, "linked.yaml")); err != nil {
				t.Fatal(err)
			}
			return "linked.yaml"
		}, "system.link"},
		{"a second name of a file outside", func(t *testing.T, project, outside string) string {
			if err := os.Link(filepath.Join(outside, "Machinefile"), filepath.Join(project, "hard.yaml")); err != nil {
				t.Skipf("no hard link across these folders: %v", err)
			}
			return "hard.yaml"
		}, "system.two-names"},
		{"a link out named by a case variant", func(t *testing.T, project, outside string) string {
			if err := os.Symlink(outside, filepath.Join(project, "Out")); err != nil {
				t.Fatal(err)
			}
			return "out/Machinefile"
		}, ""},
	} {
		t.Run(escape.does+" is refused, and nothing outside is read", func(t *testing.T) {
			on, outside := beside(t)
			file := escape.lay(t, on.world.Project, outside)
			exit, answered, said := composed(t, on)("machinefile", "plan", "dev", "--file", file)
			switch {
			case strings.Contains(answered+said, "stolen"):
				t.Errorf("the plan read the file outside: %q", answered)
			case escape.says == "" && exit == 2 && answered == "" && (said == "machinefile.no-file: "+file || said == refused+"system.link: "+file):
			case escape.says != "" && (exit != 2 || answered != "" || said != refused+escape.says+": "+file):
				t.Errorf("exit %d, answered %q, refused %q", exit, answered, said)
			case escape.says == "":
				t.Errorf("exit %d, answered %q, refused %q", exit, answered, said)
			}
			untouched(t, outside)
		})
	}
	t.Run("a folder swapped for a link out and back while its file is read never lets one through", func(t *testing.T) {
		on, outside := beside(t)
		project := on.world.Project
		lay(t, filepath.Join(project, "conf", "Machinefile"), "example: ours\n")
		told := composed(t, on)
		stop, swapped := make(chan struct{}), make(chan int, 1)
		go func() {
			turns := 0
			defer func() { swapped <- turns }()
			for {
				select {
				case <-stop:
					return
				default:
				}
				if os.Rename(filepath.Join(project, "conf"), filepath.Join(project, "kept")) != nil || os.Symlink(filepath.Join(outside, "conf"), filepath.Join(project, "conf")) != nil {
					return
				}
				time.Sleep(50 * time.Microsecond)
				if os.Remove(filepath.Join(project, "conf")) != nil || os.Rename(filepath.Join(project, "kept"), filepath.Join(project, "conf")) != nil {
					return
				}
				turns++
			}
		}()
		for range 500 {
			if _, answered, said := told("machinefile", "plan", "dev", "--file", "conf/Machinefile"); strings.Contains(answered+said, "stolen") {
				t.Errorf("a plan read the file outside: %q", answered)
				break
			}
		}
		close(stop)
		if turns := <-swapped; turns == 0 {
			t.Error("the folder was never swapped")
		}
		untouched(t, outside)
	})
	t.Run("the folder of the project swapped for a link after the program started is refused", func(t *testing.T) {
		on, outside := beside(t)
		project := on.world.Project
		told := composed(t, on)
		if err := os.Rename(project, project+".moved"); err != nil {
			t.Fatal(err)
		}
		if err := os.Symlink(outside, project); err != nil {
			t.Fatal(err)
		}
		exit, answered, said := told("machinefile", "plan", "dev")
		if strings.Contains(answered+said, "stolen") || exit != 2 || said != refused+"system.moved: Machinefile" {
			t.Errorf("exit %d, answered %q, refused %q", exit, answered, said)
		}
		untouched(t, outside)
	})
	t.Run("a file of the project is still read by its name below the folder", func(t *testing.T) {
		on, _ := beside(t)
		exit, answered, said := composed(t, on)("machinefile", "plan", "dev")
		if exit != 0 || answered != `{"machine":"dev","file":"Machinefile","steps":[{"key":"example","does":"say ours","run":"motd"}]}`+"\n" || said != "" {
			t.Errorf("exit %d, answered %q, refused %q", exit, answered, said)
		}
	})
}
