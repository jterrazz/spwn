package main

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"syscall"

	"go.yaml.in/yaml/v3"

	"spwn.sh/specs/systems/program"
	"spwn.sh/specs/systems/programs/tart"
)

// value: how the recorder is run, by hand on a Mac with the real `tart`, never by the gate.
const usage = "usage: TART_HOME=\"$(mktemp -d)/.tart\" go run ./specs/systems/programs/tart/record <case.spec.yaml>"

func main() {
	if len(os.Args) == 3 && os.Args[1] == "hold" {
		if err := holdUntilClosed(os.Args[2], os.Stdin); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, usage)
		os.Exit(2)
	}
	home, err := os.UserHomeDir()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	workdir, err := throwaway(os.Getenv("TART_HOME"), home, os.TempDir())
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error()+"\n"+usage)
		os.Exit(1)
	}
	if err := record(os.Args[1], workdir); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

// invariant: a case is recorded only with `TART_HOME` the `.tart` of an empty folder under the temporary folder, which
// becomes the case's working directory and its home: never the real `~/.tart`, whose machines are the owner's, and
// never a folder a run already wrote into.
func throwaway(tartHome, home, temp string) (string, error) {
	switch {
	case tartHome == "":
		return "", errors.New("TART_HOME is unset: tart would read and write the real ~/.tart")
	case !filepath.IsAbs(tartHome):
		return "", fmt.Errorf("TART_HOME is not an absolute path: %s", tartHome)
	}
	clean := filepath.Clean(tartHome)
	if filepath.Base(clean) != ".tart" {
		return "", fmt.Errorf("TART_HOME is not named .tart: a case says TART_HOME=$WORKDIR/.tart, and %s is not", clean)
	}
	owner := filepath.Join(home, ".tart")
	workdir, err := filepath.EvalSymlinks(filepath.Dir(clean))
	if resolved, err := filepath.EvalSymlinks(home); err == nil {
		owner = filepath.Join(resolved, ".tart")
	}
	if clean == filepath.Join(home, ".tart") || (err == nil && filepath.Join(workdir, ".tart") == owner) {
		return "", fmt.Errorf("TART_HOME is the real ~/.tart: %s holds the machines of this account", clean)
	}
	under, terr := filepath.EvalSymlinks(temp)
	if err != nil || terr != nil || !strings.HasPrefix(workdir, under+string(filepath.Separator)) {
		return "", fmt.Errorf("TART_HOME is not under the temporary folder %s: %s", temp, clean)
	}
	if entries, err := os.ReadDir(workdir); err != nil || len(entries) > 0 {
		return "", fmt.Errorf("TART_HOME is not in an empty folder: %s holds what a run left", workdir)
	}
	return workdir, nil
}

// value: the case as the recorder reads it: what it lays, what it starts and the commands it runs.
type spec struct {
	Fixture string                         `yaml:"fixture"`
	Env     []string                       `yaml:"env"`
	Serve   []map[string]map[string]string `yaml:"serve"`
	Runs    []struct {
		Command string `yaml:"command"`
		Stdin   string `yaml:"stdin"`
	} `yaml:"runs"`
}

// value: a moment as `tart` prints one, to the second, and the token of the shared framework a case writes for it.
var (
	moment = regexp.MustCompile(`[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z`)
	token  = "{{iso8601}}"
)

// invariant: a case is recorded by laying its fixture in the working directory, starting what it serves, running the
// real `tart` on each of its commands with the home and `TART_HOME` the case names, and writing back each run's exit
// and streams, a moment as the framework's token and a keyed claim's output read in order. Its description, its ground
// and its commands are the case's own, left as they are.
func record(name, workdir string) error {
	raw, err := os.ReadFile(name)
	if err != nil {
		return err
	}
	var c spec
	var doc yaml.Node
	if err := yaml.Unmarshal(raw, &c); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	if err := yaml.Unmarshal(raw, &doc); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	head, _, found := strings.Cut(string(raw), "\nruns:\n")
	if top := doc.Content[0].Content; !found || len(top) < 2 || top[len(top)-2].Value != "runs" {
		return fmt.Errorf("%s: a case ends with its runs", name)
	}
	if want := []string{"HOME=$WORKDIR", "TART_HOME=$WORKDIR/.tart"}; !slices.Equal(c.Env, want) {
		return fmt.Errorf("%s: env %v: a case of tart runs with `env: [%s]`", name, c.Env, strings.Join(want, ", "))
	}
	if c.Fixture != "" {
		if err := os.CopyFS(workdir, os.DirFS(filepath.Join(filepath.Dir(name), c.Fixture))); err != nil {
			return err
		}
	}
	env := []string{"PATH=" + os.Getenv("PATH"), "HOME=" + workdir, "TART_HOME=" + filepath.Join(workdir, ".tart")}
	holders, err := serve(c.Serve, workdir)
	defer release(holders)
	if err != nil {
		return err
	}
	text := []string{head, "runs:"}
	for i, r := range c.Runs {
		words := strings.Fields(r.Command)
		cmd := exec.Command("tart", words...)
		cmd.Dir, cmd.Env, cmd.Stdin = workdir, env, strings.NewReader(r.Stdin)
		var stdout, stderr bytes.Buffer
		cmd.Stdout, cmd.Stderr = &stdout, &stderr
		exit := 0
		if err := cmd.Run(); err != nil {
			var failed *exec.ExitError
			if !errors.As(err, &failed) {
				return fmt.Errorf("run %d `tart %s`: %w", i+1, r.Command, err)
			}
			exit = failed.ExitCode()
		}
		out := stdout.String()
		if keyed(words) {
			out = program.Keyed(out)
		}
		command, err := yaml.Marshal(r.Command)
		if err != nil {
			return err
		}
		text = append(text, "    - command: "+strings.TrimSuffix(string(command), "\n"))
		text = append(text, block("stdin", r.Stdin)...)
		text = append(text, fmt.Sprintf("      exit: %d", exit))
		text = append(text, block("stdout", moment.ReplaceAllString(out, token))...)
		text = append(text, block("stderr", moment.ReplaceAllString(stderr.String(), token))...)
	}
	return os.WriteFile(name, []byte(strings.Join(text, "\n")+"\n"), 0o644)
}

func keyed(words []string) bool {
	return slices.ContainsFunc(tart.Model().Claims, func(claim program.Claim) bool {
		_, ok := claim.Match(words)
		return ok && claim.Keyed
	})
}

// value: one stream of a run, as the cases write it: a literal block under its key, none for an empty stream, its
// last line break kept as the program printed it.
func block(key, value string) []string {
	if value == "" {
		return nil
	}
	body := strings.TrimRight(value, "\n")
	chomp := map[int]string{0: "-", 1: ""}[len(value)-len(body)]
	if len(value)-len(body) > 1 {
		chomp = "+"
	}
	indicator := ""
	if strings.HasPrefix(body, " ") {
		indicator = "4"
	}
	lines := []string{"      " + key + ": |" + indicator + chomp}
	for _, line := range strings.Split(body, "\n") {
		if line != "" {
			line = "          " + line
		}
		lines = append(lines, line)
	}
	for range len(value) - len(body) - 1 {
		lines = append(lines, "")
	}
	return lines
}

// value: what a case may start before its first run: `held`, the lock of a machine's configuration, as `tart run`
// holds it, by a process of its own so that `tart stop` ends that process and not the recorder.
func serve(entries []map[string]map[string]string, workdir string) ([]*exec.Cmd, error) {
	var holders []*exec.Cmd
	for _, entry := range entries {
		for word, env := range entry {
			if word != "held" || len(env) != 1 || env["MACHINE"] == "" {
				return holders, fmt.Errorf("serve %v: the recorder starts `- held: { MACHINE: <name> }` alone", entry)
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

// value: a process of the recorder's own program that holds the lock of one configuration, returned once it holds it.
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

func release(holders []*exec.Cmd) {
	for _, holder := range holders {
		_ = holder.Process.Kill()
		_ = holder.Wait()
	}
}
