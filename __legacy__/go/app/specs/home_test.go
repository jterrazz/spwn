package specs_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io"
	"os"
	"os/exec"
	"os/user"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"
)

// value: the environment a run of the built program is handed, written whole: the search path of the proof, a home
// made for the run with every folder the system gives a program inside it, and what the story adds. Nothing else of
// the proof's own environment reaches the program: no home, no folder of its own, no agent of keys.
func apart(home string, adds ...string) []string {
	return append([]string{"PATH=" + os.Getenv("PATH"), "HOME=" + home, "XDG_CONFIG_HOME=" + home + "/config",
		"XDG_DATA_HOME=" + home + "/data", "XDG_STATE_HOME=" + home + "/state", "XDG_CACHE_HOME=" + home + "/cache"}, adds...)
}

// value: the variables that lead a program out of the home it is handed, to the keys or the folders of whoever runs
// the proof.
var leading = []string{"SSH_AUTH_SOCK", "SSH_AGENT_PID", "GNUPGHOME", "SPWN_HOME", "TMPDIR"}

// value: the folder the homes of the runs are made in, `/tmp` resolved, as macOS links it to `/private/tmp`: short,
// so the socket of an engine in a home made there stays under the 104 bytes a socket path may hold on macOS.
func shortRoot() (string, error) { return resolved("/tmp") }

// invariant: a home made for one proof in the short root, removed when the proof ends.
func homed(t *testing.T) string {
	t.Helper()
	at, err := shortRoot()
	if err != nil {
		t.Fatal(err)
	}
	home, err := os.MkdirTemp(at, "s")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(home) })
	return home
}

// invariant: a run of the built program never reaches the home of whoever runs the proof, its `~/.spwn`, its
// `~/.ssh` or its keychain, which a home holds. It is refused unless its environment is written whole, names one home
// that is a folder `homed` made or lies inside one, and none of the real ones, keeps every folder of the system inside
// that home, and carries no variable that leads out of it.
func homeless(env []string) error {
	if env == nil {
		return errors.New("the run inherits the environment of the proof, and with it its home")
	}
	var homes []string
	for _, pair := range env {
		if name, value, _ := strings.Cut(pair, "="); name == "HOME" {
			homes = append(homes, value)
		}
	}
	if len(homes) != 1 {
		return fmt.Errorf("the run names %d homes, and a run names one, made for it", len(homes))
	}
	home, err := resolved(homes[0])
	if err != nil {
		return fmt.Errorf("the home of the run, %s, does not resolve: %w", homes[0], err)
	}
	for _, own := range ownHomes() {
		if home == own {
			return fmt.Errorf("the home of the run, %s, is the real home of whoever runs the proof", homes[0])
		}
	}
	short, err := shortRoot()
	if err != nil {
		return err
	}
	if !homedIn(home, short) {
		return fmt.Errorf("the home of the run, %s, is in no folder homed made in %s", homes[0], short)
	}
	for _, pair := range env {
		name, value, _ := strings.Cut(pair, "=")
		switch {
		case slices.Contains(leading, name):
			return fmt.Errorf("the run carries %s, which leads out of its home", name)
		case strings.HasPrefix(name, "XDG_"):
			if folder, err := resolved(value); err != nil || !within(folder, home) {
				return fmt.Errorf("the run keeps %s at %s, outside its home", name, value)
			}
		}
	}
	return nil
}

const root = "../.."

// invariant: the program a proof builds is told this computer is no Mac, whatever system the proof runs on, so what
// it lists is the same on Linux and on macOS, and that the `ssh` a login runs is the one at its place in the home,
// `.local/bin/ssh`, so a login of the program it builds never runs the system's.
func build(t *testing.T, tree string, program ...string) string {
	t.Helper()
	return compiled(t, tree, "no-mac", program...)
}

// invariant: the program built as `build` builds it, but told this computer is a Mac whatever system the proof runs
// on, so the paths a Mac takes compose and run on Linux too.
func builtAsAMac(t *testing.T, tree string) string {
	t.Helper()
	return compiled(t, tree, "mac")
}

// value: the functions of this folder that answer a program they built.
var builders = []string{"build", "builtAsAMac"}

func compiled(t *testing.T, tree, computer string, program ...string) string {
	t.Helper()
	binary := filepath.Join(t.TempDir(), "spwn")
	target := "./app/cli"
	if len(program) > 0 {
		target = program[0]
	}
	command := exec.Command("go", "build", "-ldflags=-X spwn.sh/app.computer="+computer+" -X spwn.sh/app.ssh=home", "-o", binary, target)
	command.Dir, command.Env = tree, append(os.Environ(), "GOWORK=off")
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("the program does not build: %v\n%s", err, out)
	}
	return binary
}

// invariant: the one way a proof runs the built program: in the project it names, reading the stream it is handed
// on its stdin, nothing when none is, with the environment `apart` writes for the home it is handed and what the
// story adds, refused by `homeless` before anything runs. It ends with the proof at the latest, as the test below
// says. It answers the exit status and both streams.
func told(t *testing.T, program, project, home string, in io.Reader, args []string, adds ...string) (exit int, stdout, stderr string) {
	t.Helper()
	var out, errs bytes.Buffer
	run := exec.CommandContext(t.Context(), program, args...)
	run.Dir, run.Stdin, run.Stdout, run.Stderr, run.Env = project, in, &out, &errs, apart(home, adds...)
	run.Cancel = func() error { return run.Process.Signal(syscall.SIGTERM) }
	run.WaitDelay = 2 * time.Second
	if err := homeless(run.Env); err != nil {
		t.Fatalf("%s: %v", strings.Join(args, " "), err)
	}
	if err := run.Run(); run.ProcessState != nil {
		exit = run.ProcessState.ExitCode()
	} else if err != nil {
		t.Fatal(err)
	}
	return exit, out.String(), errs.String()
}

// value: what a run printed so far, read while it still runs.
type printed struct {
	mu   sync.Mutex
	text bytes.Buffer
}

func (p *printed) Write(b []byte) (int, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.text.Write(b)
}

func (p *printed) String() string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.text.String()
}

// invariant: a run that keeps answering is started as told starts one, and what it prints is read as it comes; it
// is interrupted as a person interrupts it, by SIGINT, Ctrl-C, when interrupt is called or the proof ends, killed two
// seconds later, and interrupt returns its status once it has ended, -1 when a signal ended it.
func following(t *testing.T, program, project, home string, args []string, adds ...string) (out *printed, interrupt func() int) {
	t.Helper()
	out = &printed{}
	ctx, cancel := context.WithCancel(t.Context())
	run := exec.CommandContext(ctx, program, args...)
	run.Dir, run.Stdout, run.Env = project, out, apart(home, adds...)
	run.Cancel = func() error { return run.Process.Signal(syscall.SIGINT) }
	run.WaitDelay = 2 * time.Second
	if err := homeless(run.Env); err != nil {
		cancel()
		t.Fatalf("%s: %v", strings.Join(args, " "), err)
	}
	if err := run.Start(); err != nil {
		cancel()
		t.Fatal(err)
	}
	var once sync.Once
	interrupt = func() int {
		once.Do(func() {
			cancel()
			_ = run.Wait()
		})
		return run.ProcessState.ExitCode()
	}
	t.Cleanup(func() { interrupt() })
	return out, interrupt
}

// invariant: a run never outlives its proof: one still running when the proof ends, an engine that was held open
// and never closed among them, is sent SIGTERM then, and killed two seconds later, so the end of the proof never
// waits on it.
func TestARunThatOutlivesItsProofIsKilled(t *testing.T) {
	start := time.Now()
	t.Run("outlived", func(t *testing.T) {
		project, home := t.TempDir(), homed(t)
		done := make(chan struct{})
		t.Cleanup(func() { <-done })
		go func() {
			defer close(done)
			told(t, "/bin/sh", project, home, nil, []string{"-c", `trap '' TERM; : > "$HOME/started"; exec sleep 30`})
		}()
		if !soon(10*time.Second, func() bool { _, err := os.Stat(filepath.Join(home, "started")); return err == nil }) {
			t.Fatal("the run never started")
		}
	})
	if took := time.Since(start); took > 5*time.Second {
		t.Fatalf("the end of the proof waited %v on a run that ignores SIGTERM, want it killed within two seconds", took.Round(time.Second))
	}
}

// value: the homes of whoever runs the proof: the one its environment names and the one the system declares.
func ownHomes() []string {
	var homes []string
	if home, err := os.UserHomeDir(); err == nil {
		homes = append(homes, home)
	}
	if who, err := user.Current(); err == nil && who.HomeDir != "" {
		homes = append(homes, who.HomeDir)
	}
	for i, home := range homes {
		if at, err := resolved(home); err == nil {
			homes[i] = at
		}
	}
	return homes
}

func resolved(folder string) (string, error) {
	at, err := filepath.EvalSymlinks(folder)
	if errors.Is(err, os.ErrNotExist) {
		parent, err := resolved(filepath.Dir(folder))
		return filepath.Join(parent, filepath.Base(folder)), err
	}
	return at, err
}

func within(folder, root string) bool {
	relative, err := filepath.Rel(root, folder)
	return err == nil && relative != ".." && !strings.HasPrefix(relative, "../")
}

func madeIn(folder, root string) bool { return folder != root && within(folder, root) }

// invariant: a folder of the short root is a home only inside one `homed` made: right under the root, named `s` then
// the digits `os.MkdirTemp` adds, a folder and no link, owned by whoever runs the proof and open to no one else.
func homedIn(folder, short string) bool {
	relative, err := filepath.Rel(short, folder)
	if err != nil || !madeIn(folder, short) {
		return false
	}
	first, _, _ := strings.Cut(relative, string(filepath.Separator))
	digits := strings.TrimPrefix(first, "s")
	if digits == first || digits == "" || strings.Trim(digits, "0123456789") != "" {
		return false
	}
	info, err := os.Lstat(filepath.Join(short, first))
	if err != nil || !info.IsDir() || info.Mode().Perm() != 0o700 {
		return false
	}
	owner, ok := info.Sys().(*syscall.Stat_t)
	return ok && int(owner.Uid) == os.Getuid()
}

// invariant: the guard refuses every environment that reaches the real home, and passes the one a story is handed.
func TestARunNeverReachesTheRealHome(t *testing.T) {
	made := homed(t)
	own := ownHomes()
	if len(own) == 0 {
		t.Fatal("the proof finds no home of its own to keep the runs out of")
	}
	for _, c := range []struct {
		does string
		env  []string
		ok   bool
	}{
		{"the environment of the proof, inherited", nil, false},
		{"the environment of the proof, written out", os.Environ(), false},
		{"the real home, named", []string{"PATH=/bin", "HOME=" + own[0]}, false},
		{"the real home, through a link", []string{"PATH=/bin", "HOME=" + link(t, own[0])}, false},
		{"no home", []string{"PATH=/bin"}, false},
		{"two homes, the last of which a program reads", []string{"HOME=" + made, "HOME=" + own[0]}, false},
		{"a home outside the short root", []string{"HOME=/"}, false},
		{"a folder the proof made, not homed", apart(t.TempDir()), false},
		{"a folder of the system outside the home", append(apart(made), "XDG_CONFIG_HOME="+own[0]+"/.config"), false},
		{"the agent of keys of the proof", apart(made, "SSH_AUTH_SOCK=/tmp/agent.sock"), false},
		{"the short root itself", []string{"PATH=/bin", "HOME=/tmp"}, false},
		{"a folder of the short root named otherwise", apart(stray(t, "x", 0o700)), false},
		{"a folder of the short root open to others", apart(stray(t, "s", 0o755)), false},
		{"a folder of the short root named s and more than digits", apart(stray(t, "s-", 0o700)), false},
		{"the home a story is handed", apart(made, "SPWN_ACTIVITY_EVERY=0"), true},
		{"a home made in the short root", apart(homed(t)), true},
		{"a folder inside a home made in the short root", apart(filepath.Join(homed(t), "deeper")), true},
	} {
		if err := homeless(c.env); (err == nil) != c.ok {
			t.Errorf("%s: %v, want passed %t", c.does, err, c.ok)
		}
	}
}

func stray(t *testing.T, prefix string, mode os.FileMode) string {
	t.Helper()
	at, err := shortRoot()
	if err != nil {
		t.Fatal(err)
	}
	folder, err := os.MkdirTemp(at, prefix)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(folder) })
	if err := os.Chmod(folder, mode); err != nil {
		t.Fatal(err)
	}
	return folder
}

// value: the functions of this folder that may start a process: `compiled` runs the Go toolchain for the builders,
// `told` the built program, `following` the built program while it keeps answering, `in` the toolchain over a copy of
// the tree.
var starters = []string{"compiled", "told", "following", "in"}

// value: the functions that run the built program in the home they are handed, under the guard that holds it.
var runners = []string{"told", "following"}

// invariant: the program `build` answers is run by `told` and `following` alone, so no run of it escapes the home it
// is handed and the guard that holds it: no function of this folder but the starters starts a process, and every use
// of what `build` answered is handed to one of the two.
func TestEveryRunOfTheProgramIsTold(t *testing.T) {
	files, err := filepath.Glob("*_test.go")
	if err != nil {
		t.Fatal(err)
	}
	fileset := token.NewFileSet()
	for _, file := range files {
		parsed, err := parser.ParseFile(fileset, file, nil, 0)
		if err != nil {
			t.Fatal(err)
		}
		for _, finding := range bypasses(fileset, parsed) {
			t.Error(finding)
		}
	}
	for _, c := range []struct {
		does   string
		source string
		want   []string
	}{
		{"a run through told", "package specs_test\n\nfunc journey(t *testing.T) {\n\tbinary := build(t, root)\n\ttold(t, binary, project, home, nil)\n}\n", nil},
		{"a process a proof starts itself", "package specs_test\n\nfunc journey(t *testing.T) {\n\t_ = exec.Command(\"/tmp/spwn\", \"machines\", \"list\").Run()\n}\n",
			[]string{"journey.go:4:6: journey starts a process: only compiled, told, following, in do, so a run of the program goes through told and its home"}},
		{"a run that keeps answering, through following", "package specs_test\n\nfunc journey(t *testing.T) {\n\tbinary := build(t, root)\n\tfollowing(t, binary, project, home, nil)\n}\n", nil},
		{"the built program handed to another helper", "package specs_test\n\nfunc journey(t *testing.T) {\n\tbinary := build(t, root)\n\tin(t, project, binary, \"machines\", \"list\")\n}\n",
			[]string{"journey.go:5:17: the program `build` answered is used outside `told`, so its run escapes the home it is handed"}},
		{"the program built as a Mac handed to another helper", "package specs_test\n\nfunc journey(t *testing.T) {\n\tbinary := builtAsAMac(t, root)\n\tin(t, project, binary, \"machines\", \"list\")\n}\n",
			[]string{"journey.go:5:17: the program `build` answered is used outside `told`, so its run escapes the home it is handed"}},
	} {
		parsed, err := parser.ParseFile(fileset, "journey.go", c.source, 0)
		if err != nil {
			t.Fatal(err)
		}
		if got := bypasses(fileset, parsed); !slices.Equal(got, c.want) {
			t.Errorf("%s: %q, want %q", c.does, got, c.want)
		}
	}
}

// value: what in a file of this folder runs a process outside the functions that may, or hands the built program to
// anything but `told` and `following`.
func bypasses(fileset *token.FileSet, parsed *ast.File) []string {
	var v []string
	for _, declared := range parsed.Decls {
		function, ok := declared.(*ast.FuncDecl)
		if !ok || function.Body == nil {
			continue
		}
		if !slices.Contains(starters, function.Name.Name) {
			ast.Inspect(function.Body, func(node ast.Node) bool {
				if call, ok := node.(*ast.CallExpr); ok && starts(call) {
					v = append(v, fmt.Sprintf("%s: %s starts a process: only %s do, so a run of the program goes through told and its home", fileset.Position(call.Pos()), function.Name.Name, strings.Join(starters, ", ")))
				}
				return true
			})
		}
		for _, at := range untold(function) {
			v = append(v, fmt.Sprintf("%s: the program `build` answered is used outside `told`, so its run escapes the home it is handed", fileset.Position(at)))
		}
	}
	return v
}

// value: where a function uses the program `build` answered other than as what it hands to `told`.
func untold(function *ast.FuncDecl) []token.Pos {
	built := map[string]bool{}
	ast.Inspect(function.Body, func(node ast.Node) bool {
		if assigned, ok := node.(*ast.AssignStmt); ok && len(assigned.Rhs) == 1 && slices.ContainsFunc(builders, func(builder string) bool { return calls(assigned.Rhs[0], builder) }) {
			for _, name := range assigned.Lhs {
				if ident, ok := name.(*ast.Ident); ok {
					built[ident.Name] = true
				}
			}
		}
		return true
	})
	handed := map[*ast.Ident]bool{}
	ast.Inspect(function.Body, func(node ast.Node) bool {
		switch n := node.(type) {
		case *ast.CallExpr:
			if slices.ContainsFunc(runners, func(runner string) bool { return calls(n, runner) }) {
				for _, argument := range n.Args {
					if ident, ok := argument.(*ast.Ident); ok {
						handed[ident] = true
					}
				}
			}
		case *ast.AssignStmt:
			for _, name := range n.Lhs {
				if ident, ok := name.(*ast.Ident); ok {
					handed[ident] = true
				}
			}
		}
		return true
	})
	var at []token.Pos
	ast.Inspect(function.Body, func(node ast.Node) bool {
		if ident, ok := node.(*ast.Ident); ok && built[ident.Name] && !handed[ident] {
			at = append(at, ident.Pos())
		}
		return true
	})
	return at
}

func starts(call *ast.CallExpr) bool {
	selected, ok := call.Fun.(*ast.SelectorExpr)
	if !ok {
		return false
	}
	from, ok := selected.X.(*ast.Ident)
	return ok && from.Name == "exec" && (selected.Sel.Name == "Command" || selected.Sel.Name == "CommandContext")
}

func calls(expression ast.Expr, name string) bool {
	call, ok := expression.(*ast.CallExpr)
	if !ok {
		return false
	}
	ident, ok := call.Fun.(*ast.Ident)
	return ok && ident.Name == name
}

func link(t *testing.T, to string) string {
	t.Helper()
	at := filepath.Join(t.TempDir(), "home")
	if err := os.Symlink(to, at); err != nil {
		t.Fatal(err)
	}
	return at
}
