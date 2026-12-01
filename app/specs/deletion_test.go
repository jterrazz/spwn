package specs_test

import (
	"context"
	"crypto/sha256"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

const list = "app/extensions.go"

// value: what a copy of the tree is made of: the module, the folders that hold its code and its laws, and the fake
// systems its proofs run on.
var copied = []string{"go.mod", "go.sum", "product.yaml", "core", "extensions", "primitives", "ui", "store", "app", "specs/architecture", "specs/systems"}

func listed(t *testing.T) []string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(root, list))
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, line := range strings.Split(string(raw), "\n") {
		if name, found := strings.CutSuffix(strings.TrimSpace(line), ".Extension(),"); found {
			names = append(names, name)
		}
	}
	return names
}

// value: whether an extension is written: an outline holds nothing that runs, so it is deleted with all of them at
// once and not alone.
func living(t *testing.T, name string) bool {
	t.Helper()
	manifest, err := os.ReadFile(filepath.Join(root, "extensions", name, "extension.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	return strings.Contains(string(manifest), "\nstatus: living\n")
}

func clone(t *testing.T) string {
	t.Helper()
	slot(t)
	tree := t.TempDir()
	for _, name := range copied {
		from, to := filepath.Join(root, name), filepath.Join(tree, name)
		info, err := os.Stat(from)
		switch {
		case err != nil:
			continue
		case info.IsDir():
			err = filepath.WalkDir(from, func(name string, entry fs.DirEntry, err error) error {
				relative, _ := filepath.Rel(from, name)
				switch {
				case err != nil:
					return err
				case entry.Name() == "node_modules" || entry.Name() == "dist":
					return fs.SkipDir
				case entry.IsDir():
					return os.MkdirAll(filepath.Join(to, relative), 0o755)
				}
				raw, err := os.ReadFile(name)
				if err != nil {
					return err
				}
				return os.WriteFile(filepath.Join(to, relative), raw, 0o644)
			})
		default:
			var raw []byte
			if err = os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
				break
			}
			if raw, err = os.ReadFile(from); err == nil {
				err = os.WriteFile(to, raw, 0o644)
			}
		}
		if err != nil {
			t.Fatal(err)
		}
	}
	return tree
}

// value: every file written by hand that the deletion of an extension may not touch: the core, the primitives, what
// surfaces are drawn with, and the hosts of the program, the list of extensions and what is generated excepted.
func handwritten(t *testing.T, tree string) map[string][sha256.Size]byte {
	t.Helper()
	sums := map[string][sha256.Size]byte{}
	for _, folder := range []string{"core", "primitives", "ui", "app"} {
		err := filepath.WalkDir(filepath.Join(tree, folder), func(name string, entry fs.DirEntry, err error) error {
			relative, _ := filepath.Rel(tree, name)
			if err != nil || entry.IsDir() || relative == list || strings.Contains(relative, ".generated.") || entry.Name() == "SKILL.md" || relative == "core/extension/api.txt" {
				return err
			}
			raw, err := os.ReadFile(name)
			sums[relative] = sha256.Sum256(raw)
			return err
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	return sums
}

// invariant: the copies hold the machine and no more. A quarter of the processors' worth of copies run at once, each
// building with its share of them, so a gate beside them keeps its processors.
var (
	slots  = make(chan struct{}, max(1, runtime.NumCPU()/4))
	builds = "-p=" + strconv.Itoa(max(1, runtime.NumCPU()/cap(slots)))
)

func slot(t *testing.T) {
	t.Helper()
	slots <- struct{}{}
	t.Cleanup(func() { <-slots })
}

// value: the proof's own end, a minute before its deadline, so a run killed there still fails the proof by its name
// and leaves the proof the time to clean what it made.
func ahead(t *testing.T) context.Context {
	t.Helper()
	deadline, set := t.Deadline()
	if !set {
		return t.Context()
	}
	ctx, cancel := context.WithDeadline(t.Context(), deadline.Add(-time.Minute))
	t.Cleanup(cancel)
	return ctx
}

// invariant: a copy builds with `-trimpath`, so what it did not change is what the build cache already holds under
// any copy's folder: the deletions compile only what each changed, and the cache does not grow by a module per copy.
// What a run writes goes in one folder of its own, removed when it ends, and a run still going when its context ends
// is killed with every process it started, so a proof that times out leaves nothing behind; one whose output a stray
// process still holds is let go ten seconds after it ends.
func in(ctx context.Context, t *testing.T, tree string, words ...string) (string, error) {
	t.Helper()
	scratch, err := os.MkdirTemp("", "del")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(scratch)
	command := exec.CommandContext(ctx, words[0], words[1:]...)
	command.Dir = tree
	command.Env = append(os.Environ(), "GOWORK=off", "GOFLAGS=-mod=mod -trimpath "+builds, "GOTMPDIR="+scratch, "TMPDIR="+scratch)
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	command.Cancel = func() error { return syscall.Kill(-command.Process.Pid, syscall.SIGKILL) }
	command.WaitDelay = 10 * time.Second
	out, err := command.CombinedOutput()
	return string(out), err
}

// value: the check the desktop's builds run on the engine before they bundle it, from the root of the tree.
const unproved = "app/desktop/specs/bench/unproved.sh"

// invariant: an engine is bundled only when no seam of a proof reached its build: one built with `-X spwn.sh/app.`
// on its line, or by a host whose GOFLAGS set it, even under `-trimpath`, which hides it from the engine's record, is
// refused in one sentence; one built plainly passes in silence. The check runs with the GOFLAGS of the build, as the
// desktop's builds run both in one shell.
func TestAShippedEngineCarriesNoSeamOfAProof(t *testing.T) {
	ctx := ahead(t)
	for _, c := range []struct {
		name, goflags string
		line          []string
		refused       bool
	}{
		{"built with the seams of the proofs on its line", "-mod=mod", []string{"-ldflags=-X spwn.sh/app.computer=no-mac -X spwn.sh/app.ssh=home"}, true},
		{"built under a host's GOFLAGS, with -trimpath", "-mod=mod -trimpath -ldflags=-X=spwn.sh/app.ssh=home", nil, true},
		{"built plainly", "-mod=mod", nil, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			engine := filepath.Join(t.TempDir(), "spwn-next")
			host := []string{"env", "GOFLAGS=" + c.goflags}
			if out, err := in(ctx, t, root, slices.Concat(host, []string{"go", "build"}, c.line, []string{"-o", engine, "./app/cli"})...); err != nil {
				t.Fatalf("the engine does not build: %v\n%s", err, out)
			}
			out, err := in(ctx, t, root, slices.Concat(host, []string{"sh", unproved, engine})...)
			said := "refused: " + engine + " was built with a seam of a proof, -X spwn.sh/app., which no shipped engine carries\n"
			switch {
			case c.refused && (err == nil || out != said):
				t.Errorf("got %v, %q; want it refused, saying %q", err, out, said)
			case !c.refused && (err != nil || out != ""):
				t.Errorf("got %v, %q; want it passed in silence", err, out)
			}
		})
	}
}

// invariant: each target of the Makefile that builds the program, the specimen and every guest's own program, runs
// the check on each program at the line after the one that built it, before anything else reads it.
func TestEveryBuildOfTheMakefileChecksWhatItBuilt(t *testing.T) {
	ctx := ahead(t)
	built := regexp.MustCompile(`\bgo build (?:.* )?-o (\S+) `)
	for _, target := range []string{"build", "guests", "skeleton-build"} {
		out, err := in(ctx, t, root, "make", "--no-print-directory", "-n", target)
		if err != nil {
			t.Fatalf("make -n %s: %v\n%s", target, err, out)
		}
		lines, programs := strings.Split(out, "\n"), 0
		for i, line := range lines {
			at := built.FindStringSubmatch(line)
			if at == nil {
				continue
			}
			programs++
			if want := "sh " + unproved + " " + at[1]; i+1 == len(lines) || lines[i+1] != want {
				t.Errorf("make %s builds %s and does not run %q next", target, at[1], want)
			}
		}
		if programs == 0 {
			t.Errorf("make %s builds no program: its recipe was not read\n%s", target, out)
		}
	}
}

// invariant: the check never passes an engine it could not read: a file that is no program of Go, or a host whose
// `go` cannot say its GOFLAGS, is refused in one sentence, since what `go` failed to print holds no seam to find.
func TestAnEngineTheCheckCannotReadIsRefused(t *testing.T) {
	ctx := ahead(t)
	failing := t.TempDir()
	if err := os.WriteFile(filepath.Join(failing, "go"), []byte("#!/bin/sh\nexit 1\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		name, path, said string
	}{
		{"a file that is no program of Go", os.Getenv("PATH"), "refused: go version -m cannot read %s, so whether a seam of a proof reached its build is unknown\n"},
		{"a host whose go cannot say its GOFLAGS", failing + string(os.PathListSeparator) + os.Getenv("PATH"), "refused: go env cannot say the GOFLAGS of this host, so whether a seam of a proof reached %s is unknown\n"},
	} {
		t.Run(c.name, func(t *testing.T) {
			engine := filepath.Join(t.TempDir(), "spwn-next")
			if err := os.WriteFile(engine, []byte("#!/bin/sh\n"), 0o755); err != nil {
				t.Fatal(err)
			}
			out, err := in(ctx, t, root, "env", "PATH="+c.path, "GOFLAGS=-mod=mod", "sh", unproved, engine)
			if said := fmt.Sprintf(c.said, engine); err == nil || out != said {
				t.Errorf("got %v, %q; want it refused, saying %q", err, out, said)
			}
		})
	}
}

// value: the deletion of an extension, as a person does it: its folder, and the lines of the list that say its name,
// which in Go are its line and the import that line needs.
func remove(t *testing.T, tree, name string) {
	t.Helper()
	if err := os.RemoveAll(filepath.Join(tree, "extensions", name)); err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(filepath.Join(tree, list))
	if err != nil {
		t.Fatal(err)
	}
	kept := slices.DeleteFunc(strings.Split(string(raw), "\n"), func(line string) bool {
		return strings.Contains(line, `extensions/`+name+`"`) || strings.TrimSpace(line) == name+".Extension(),"
	})
	if err := os.WriteFile(filepath.Join(tree, list), []byte(strings.Join(kept, "\n")), 0o644); err != nil {
		t.Fatal(err)
	}
}

// invariant: the deletion test, for every extension the program lists and for all of them at once: with its folder
// and its line gone, what is generated is written again, the program builds, the proofs of the core and of the
// primitives pass, and no file written by hand in the core, the primitives, ui or the hosts has changed by a byte.
func TestEveryExtensionCanBeDeleted(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it once per extension")
	}
	names := listed(t)
	if len(names) < 3 {
		t.Fatalf("the program lists %v: the list is not read", names)
	}
	cases := map[string][]string{"all of them": names}
	for _, name := range names {
		if living(t, name) {
			cases[name] = []string{name}
		}
	}
	if len(cases) < 3 {
		t.Fatalf("of %v, fewer than two are living: the manifests are not read", names)
	}
	for title, gone := range cases {
		t.Run(title, func(t *testing.T) {
			t.Parallel()
			tree := clone(t)
			before := handwritten(t, tree)
			for _, name := range gone {
				remove(t, tree, name)
			}
			for _, step := range [][]string{
				{"go", "test", "-count=1", "-run", "TestWhatIsGeneratedIsFresh", "./specs/architecture/skeleton", "-update"},
				{"go", "build", "-o", filepath.Join(t.TempDir(), "spwn"), "./app/cli"},
				{"go", "vet", "./core/...", "./primitives/...", "./app/..."},
				{"go", "test", "-count=1", "./core/...", "./primitives/..."},
			} {
				if out, err := in(ahead(t), t, tree, step...); err != nil {
					t.Fatalf("without %v, `%s` fails: %v\n%s", gone, strings.Join(step, " "), err, out)
				}
			}
			after := handwritten(t, tree)
			for name, sum := range before {
				if changed, kept := after[name]; !kept || changed != sum {
					t.Errorf("without %v, %s changed: the deletion of an extension touches no file written by hand", gone, name)
				}
			}
			for name := range after {
				if _, was := before[name]; !was {
					t.Errorf("without %v, %s appeared", gone, name)
				}
			}
		})
	}
}

const effects = "store/store.go"

var effectLine = regexp.MustCompile(`(?m)^\t(\w+) "spwn\.sh/(store/[a-z-]+/[a-z0-9-]+)"$`)

// invariant: the deletion test, for the effect of every plugin of the store that has one: with its folder and its
// line gone, what is generated is written again, the program builds, the proofs of the core pass, and no file written
// by hand in the core, the primitives, ui or the hosts has changed by a byte.
func TestEveryEffectOfAPluginCanBeDeleted(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it once per effect")
	}
	raw, err := os.ReadFile(filepath.Join(root, effects))
	if err != nil {
		t.Fatal(err)
	}
	found := effectLine.FindAllStringSubmatch(string(raw), -1)
	if len(found) == 0 {
		t.Fatalf("%s lists no effect: the list is not read", effects)
	}
	for _, effect := range found {
		name, folder := effect[1], effect[2]
		t.Run(folder, func(t *testing.T) {
			t.Parallel()
			tree := clone(t)
			before := handwritten(t, tree)
			if err := os.RemoveAll(filepath.Join(tree, folder)); err != nil {
				t.Fatal(err)
			}
			kept := slices.DeleteFunc(strings.Split(string(raw), "\n"), func(line string) bool {
				return strings.Contains(line, folder+`"`) || strings.TrimSpace(line) == name+".Effect(),"
			})
			if err := os.WriteFile(filepath.Join(tree, effects), []byte(strings.Join(kept, "\n")), 0o644); err != nil {
				t.Fatal(err)
			}
			for _, step := range [][]string{
				{"go", "test", "-count=1", "-run", "TestWhatIsGeneratedIsFresh", "./specs/architecture/skeleton", "-update"},
				{"go", "build", "-o", filepath.Join(t.TempDir(), "spwn"), "./app/cli"},
				{"go", "vet", "./core/...", "./store/...", "./app/..."},
				{"go", "test", "-count=1", "./core/...", "./store/..."},
			} {
				if out, err := in(ahead(t), t, tree, step...); err != nil {
					t.Fatalf("without %s, `%s` fails: %v\n%s", folder, strings.Join(step, " "), err, out)
				}
			}
			after := handwritten(t, tree)
			for name, sum := range before {
				if changed, kept := after[name]; !kept || changed != sum {
					t.Errorf("without %s, %s changed: the deletion of an effect touches no file written by hand", folder, name)
				}
			}
			for name := range after {
				if _, was := before[name]; !was {
					t.Errorf("without %s, %s appeared", folder, name)
				}
			}
		})
	}
}

// invariant: the deletion test of an effect bites: a core that names the effect of a plugin does not build once the
// plugin is gone.
func TestTheDeletionTestRefusesACoreThatNamesAnEffect(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it")
	}
	raw, err := os.ReadFile(filepath.Join(root, effects))
	if err != nil {
		t.Fatal(err)
	}
	found := effectLine.FindStringSubmatch(string(raw))
	if found == nil {
		t.Fatalf("%s lists no effect: the list is not read", effects)
	}
	tree := clone(t)
	naming := "package overview\n\nimport _ \"spwn.sh/" + found[2] + "\"\n"
	if err := os.WriteFile(filepath.Join(tree, "core/machine/overview/naming.go"), []byte(naming), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.RemoveAll(filepath.Join(tree, found[2])); err != nil {
		t.Fatal(err)
	}
	if out, err := in(ahead(t), t, tree, "go", "build", "./core/..."); err == nil {
		t.Errorf("a core that imports %s built without it:\n%s", found[2], out)
	}
}

// invariant: the deletion test bites: a core that names an extension does not build once the extension is gone.
func TestTheDeletionTestRefusesACoreThatNamesAnExtension(t *testing.T) {
	if testing.Short() {
		t.Skip("copies the tree and builds it")
	}
	names := listed(t)
	tree := clone(t)
	naming := "package overview\n\nimport _ \"spwn.sh/extensions/" + names[0] + "\"\n"
	if err := os.WriteFile(filepath.Join(tree, "core/machine/overview/naming.go"), []byte(naming), 0o644); err != nil {
		t.Fatal(err)
	}
	remove(t, tree, names[0])
	if out, err := in(ahead(t), t, tree, "go", "build", "./core/..."); err == nil {
		t.Errorf("a core that imports %s built without it:\n%s", names[0], out)
	}
}

// invariant: a run in a copy ends a minute before its proof's deadline; one that outlives its end is killed with every
// process it started, and the folder it wrote in is gone with it.
func TestARunThatOutlivesTheDeletionTestLeavesNothing(t *testing.T) {
	if deadline, set := t.Deadline(); set {
		if end, _ := ahead(t).Deadline(); !end.Equal(deadline.Add(-time.Minute)) {
			t.Errorf("a run in a copy ends at %s, and the proof's deadline is %s", end, deadline)
		}
	}
	dir := t.TempDir()
	started := filepath.Join(dir, "started")
	if err := syscall.Mkfifo(started, 0o600); err != nil {
		t.Fatal(err)
	}
	ctx, end := context.WithCancel(t.Context())
	defer end()
	go func() {
		defer end()
		if said, err := os.ReadFile(started); err != nil || len(said) == 0 {
			t.Errorf("the run never said it started: %v", err)
		}
	}()
	out, err := in(ctx, t, dir, "/bin/sh", "-c", `echo "$TMPDIR"; : > "$TMPDIR/left"; sleep 30 & echo $!; echo started > "$1"; wait`, "sh", started)
	lines := strings.Split(strings.TrimSpace(out), "\n")
	if err == nil || len(lines) != 2 {
		t.Fatalf("a run of 30 s ended at its end with %v, printing %q", err, out)
	}
	scratch, sleeping := lines[0], lines[1]
	if filepath.Dir(scratch) != filepath.Clean(os.TempDir()) || !strings.HasPrefix(filepath.Base(scratch), "del") {
		t.Errorf("the run wrote in %q, not in a folder of its own", scratch)
	}
	if _, err := os.Stat(scratch); !os.IsNotExist(err) {
		t.Errorf("%s is left behind: %v", scratch, err)
	}
	state, _ := in(t.Context(), t, dir, "ps", "-o", "stat=", "-p", sleeping)
	if state = strings.TrimSpace(state); state != "" && !strings.HasPrefix(state, "Z") {
		t.Errorf("the process %s the run started outlived it, in the state %q", sleeping, state)
	}
}
