package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"

	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

// value: what a guest says of the cases it ran: each run's exit and its two streams as the real program printed them,
// a keyed claim's output read in order; the release of its system and of each program it ran; and each case it could
// not run, with why.
type Report struct {
	System   string            `json:"system"`
	Release  string            `json:"release"`
	Versions map[string]string `json:"versions"`
	Cases    map[string][]Said `json:"cases"`
	Refused  map[string]string `json:"refused"`
}

// value: what one run of a case said on the real system.
type Said struct {
	Exit   int    `json:"exit"`
	Stdout string `json:"stdout"`
	Stderr string `json:"stderr"`
}

// invariant: inside the guest, each case of a program the system has runs from a folder of its own the runner made,
// empty but for the case's fixture, which is its home and the only place it writes; what it serves is started first;
// each run is the real program with the words of its command and the environment the case names, `$WORKDIR` that
// folder. Nothing is compared here: the guest says, and the run that made it judges.
func guest(in marked, name, only, folder string, out io.Writer) error {
	at := slices.IndexFunc(systems.All(), func(s systems.System) bool { return s.Name == name })
	if at < 0 {
		return fmt.Errorf("no system is called %q", name)
	}
	system := systems.All()[at]
	cases, err := systems.Read(os.DirFS(folder))
	if err != nil {
		return err
	}
	if err := prepare(in, name); err != nil {
		return err
	}
	report := Report{System: name, Release: release(), Versions: map[string]string{}, Cases: map[string][]Said{}, Refused: map[string]string{}}
	for _, file := range slices.Sorted(maps.Keys(cases)) {
		program := programOf(file)
		if !system.Runs(program, cases[file]) || (only != "" && program != only) {
			continue
		}
		if _, err := exec.LookPath(program); err != nil {
			report.Refused[file] = fmt.Sprintf("this guest has no %s on its PATH", program)
			continue
		}
		if _, seen := report.Versions[program]; !seen {
			report.Versions[program] = versionOf(program)
		}
		said, err := runCase(in, folder, file, program, cases[file])
		if err != nil {
			report.Refused[file] = err.Error()
			continue
		}
		report.Cases[file] = said
	}
	encoder := json.NewEncoder(out)
	encoder.SetIndent("", "  ")
	return encoder.Encode(report)
}

// value: where `real guest` was started: the system it was told it is, what the runner said it marked and what the
// marker holds, the platform and release it runs on, its home and the temporary folder of its account.
type here struct {
	System, Said, Written, GOOS, Release, Home, Temp string
}

// invariant: the cases run real programs, `rm` among them, so `real guest` runs only inside a guest the runner made
// for this run, whose marker holds what the runner said it wrote, on the platform and release of the system named,
// with a home under the temporary folder, never a person's. Anywhere else it refuses before any case runs.
func refuse(h here) error {
	image, known := images[h.System]
	home, _ := filepath.EvalSymlinks(h.Home)
	temp, _ := filepath.EvalSymlinks(h.Temp)
	switch {
	case !known:
		return fmt.Errorf("no system is called %q", h.System)
	case h.Said == "" || h.Written != h.Said:
		return fmt.Errorf("refused: %s does not hold what the runner wrote when it made this guest, so this is not a guest of a real run", marker)
	case h.GOOS != image.GOOS || !strings.HasPrefix(h.Release, image.Release):
		return fmt.Errorf("refused: this is %s, %s, and not %s", h.GOOS, h.Release, h.System)
	case h.Home == "" || home == "" || temp == "" || !strings.HasPrefix(home, temp+string(filepath.Separator)):
		return fmt.Errorf("refused: HOME=%s is not a folder the runner made under %s, and a case never runs from a person's home", h.Home, h.Temp)
	}
	return nil
}

// value: a guest the runner marked, as refuse admitted it: the words a run as root is started behind there, `sudo -n`,
// which never asks for a password. The zero value is no guest, and runs nothing as root.
type marked struct {
	sudo []string
}

// invariant: root is reached only through a guest refuse admitted; anywhere else nothing runs at all.
func admit(h here) (marked, error) {
	if err := refuse(h); err != nil {
		return marked{}, err
	}
	return marked{sudo: []string{"sudo", "-n"}}, nil
}

// value: what a system's guest is given as root before its cases run, beyond the image it was made of: Ubuntu's
// Tailscale, from Tailscale's own archive, whose daemon starts signed in to no tailnet. Nothing here signs in.
var prepared = map[string][][]string{
	"ubuntu-24.04": {
		{"curl", "-fsSLo", "/usr/share/keyrings/tailscale-archive-keyring.gpg", "https://pkgs.tailscale.com/stable/ubuntu/noble.noarmor.gpg"},
		{"curl", "-fsSLo", "/etc/apt/sources.list.d/tailscale.list", "https://pkgs.tailscale.com/stable/ubuntu/noble.tailscale-keyring.list"},
		{"apt-get", "update", "-qq"},
		{"apt-get", "install", "-y", "-qq", "tailscale"},
	},
}

func prepare(in marked, system string) error {
	for _, step := range prepared[system] {
		argv, err := asRoot(in, step)
		if err != nil {
			return err
		}
		cmd := exec.Command(argv[0], argv[1:]...)
		cmd.Env = append(os.Environ(), "DEBIAN_FRONTEND=noninteractive")
		if out, err := cmd.CombinedOutput(); err != nil {
			return fmt.Errorf("the guest was not prepared: `%s`: %v\n%s", strings.Join(step, " "), err, out)
		}
	}
	return nil
}

// invariant: a run as root is the run behind the marked guest's `sudo -n`; with no marked guest it is refused, so no
// root run ever reaches a host.
func asRoot(in marked, argv []string) ([]string, error) {
	if len(in.sudo) == 0 {
		return nil, fmt.Errorf("`%s` runs as root, which only a guest the runner marked does", strings.Join(argv, " "))
	}
	return slices.Concat(in.sudo, argv), nil
}

// invariant: a run of `sudo` is a run as root, `-n` and the run it stands for, started behind the marked guest's own
// `sudo -n` and never by the words the case wrote; any other run is the case's program and its words.
func command(in marked, name string, words []string) ([]string, error) {
	if name != "sudo" {
		return slices.Concat([]string{name}, words), nil
	}
	if len(words) < 2 || words[0] != "-n" {
		return nil, fmt.Errorf("`sudo %s`: a run as root is `sudo -n <program> ...`, which asks no password", strings.Join(words, " "))
	}
	return asRoot(in, words[1:])
}

func runCase(in marked, folder, file, name string, c systems.Case) ([]Said, error) {
	for _, r := range c.Runs {
		if _, err := command(in, name, strings.Fields(r.Command)); err != nil {
			return nil, err
		}
	}
	workdir, err := os.MkdirTemp("", "case-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(workdir)
	if workdir, err = filepath.EvalSymlinks(workdir); err != nil {
		return nil, err
	}
	if c.Fixture != "" {
		if err := os.CopyFS(workdir, os.DirFS(filepath.Join(folder, path.Dir(file), c.Fixture))); err != nil {
			return nil, err
		}
	}
	env := []string{"PATH=" + os.Getenv("PATH")}
	for _, variable := range c.Env {
		env = append(env, strings.ReplaceAll(variable, "$WORKDIR", workdir))
	}
	holders, err := serve(c.Serve, workdir)
	defer releaseAll(holders)
	if err != nil {
		return nil, err
	}
	var said []Said
	for i, r := range c.Runs {
		words := strings.Fields(r.Command)
		run, _ := command(in, name, words)
		cmd := exec.Command(run[0], run[1:]...)
		cmd.Dir, cmd.Env, cmd.Stdin = workdir, env, strings.NewReader(r.Stdin)
		var stdout, stderr bytes.Buffer
		cmd.Stdout, cmd.Stderr = &stdout, &stderr
		exit := 0
		if err := cmd.Run(); err != nil {
			var failed *exec.ExitError
			if !errors.As(err, &failed) {
				return nil, fmt.Errorf("run %d `%s %s`: %w", i+1, name, r.Command, err)
			}
			exit = failed.ExitCode()
		}
		printed := stdout.String()
		if keyed(name, words) {
			printed = program.Keyed(printed)
		}
		said = append(said, Said{Exit: exit, Stdout: worded(printed, workdir), Stderr: worded(stderr.String(), workdir)})
	}
	return said, nil
}

// invariant: the folder a case ran from is said in what it printed by the word its environment names it with, so a
// case holds a home that no two runs share.
func worded(printed, workdir string) string {
	return strings.ReplaceAll(printed, workdir, systems.Workdir)
}

func keyed(name string, words []string) bool {
	for _, model := range systems.Models() {
		if model.Program != name {
			continue
		}
		return slices.ContainsFunc(model.Claims, func(claim program.Claim) bool {
			_, ok := claim.Match(words)
			return ok && claim.Keyed
		})
	}
	return false
}

func programOf(file string) string {
	return path.Base(path.Dir(path.Dir(file)))
}

// value: the release of the system the guest is, as it names itself.
func release() string {
	if runtime.GOOS == "darwin" {
		out, _ := exec.Command("sw_vers", "-productVersion").Output()
		return "macOS " + strings.TrimSpace(string(out))
	}
	raw, _ := os.ReadFile("/etc/os-release")
	for _, line := range strings.Split(string(raw), "\n") {
		if value, ok := strings.CutPrefix(line, "PRETTY_NAME="); ok {
			return strings.Trim(value, `"`)
		}
	}
	return runtime.GOOS
}

// value: the first line a program prints of its own release, none for one that has no `--version`, as the BSD
// `mkdir` and `rm` of macOS.
func versionOf(name string) string {
	out, err := exec.Command(name, "--version").Output()
	if err != nil {
		return ""
	}
	line, _, _ := strings.Cut(strings.TrimSpace(string(out)), "\n")
	return line
}

// value: what a case may start before its first run: `held`, the lock of a machine's configuration, as `tart run`
// holds it, by a process of the runner's own so that `tart stop` ends that process and not the runner.
func serve(entries []map[string]map[string]string, workdir string) ([]*exec.Cmd, error) {
	var holders []*exec.Cmd
	for _, entry := range entries {
		for word, env := range entry {
			if word != "held" || len(env) != 1 || env["MACHINE"] == "" {
				return holders, fmt.Errorf("serve %v: the runner starts `- held: { MACHINE: <name> }` alone", entry)
			}
			holder, err := hold(filepath.Join(workdir, ".tart", "vms", env["MACHINE"], "config.json"))
			if holder != nil {
				holders = append(holders, holder)
			}
			if err != nil {
				return holders, err
			}
		}
	}
	return holders, nil
}

// value: a process of the runner's own program that holds the lock of one configuration, returned once it holds it.
func hold(config string) (*exec.Cmd, error) {
	self, err := os.Executable()
	if err != nil {
		return nil, err
	}
	cmd := exec.Command(self, "hold", config)
	if _, err := cmd.StdinPipe(); err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	if line, err := bufio.NewReader(out).ReadString('\n'); err != nil || line != "held\n" {
		return cmd, fmt.Errorf("the lock of %s was not held: %q %v", config, line, err)
	}
	return cmd, nil
}

// invariant: the holder takes a write lock on the whole configuration, says `held`, and keeps it until its stdin
// closes or it is ended, as `tart stop` ends the process of a running machine.
func holdUntilClosed(config string, stdin io.Reader) error {
	file, err := os.OpenFile(config, os.O_RDWR, 0)
	if err != nil {
		return err
	}
	defer file.Close()
	lock := syscall.Flock_t{Type: syscall.F_WRLCK, Whence: io.SeekStart}
	if err := syscall.FcntlFlock(file.Fd(), syscall.F_SETLK, &lock); err != nil {
		return fmt.Errorf("lock %s: %w", config, err)
	}
	fmt.Println("held")
	_, err = io.Copy(io.Discard, stdin)
	return err
}

func releaseAll(holders []*exec.Cmd) {
	for _, holder := range holders {
		_ = holder.Process.Kill()
		_ = holder.Wait()
	}
}
