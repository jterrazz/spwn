package main

import (
	"archive/tar"
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"

	"go.yaml.in/yaml/v3"

	"spwn.sh/specs/systems"
)

// value: the folder of the fake systems, from the root of the repository, and what a real run writes in it.
const (
	folder  = "specs/systems"
	rows    = "attested"
	pending = "pending.txt"
)

// value: the image today's engine makes a throwaway guest of, for each system, and the platform the runner is built
// for to run inside it. The new engine's own guests are the REAL lot's.
var images = map[string]struct{ Image, GOOS, Release string }{
	"ubuntu-24.04": {"base-ubuntu", "linux", "Ubuntu 24.04"},
	"macos":        {"base-macos", "darwin", "macOS "},
}

// value: where the runner marks a guest it made, outside any home, with the guest's name and a word drawn for the run.
const marker = "/var/tmp/spwn-proof-guest"

type run struct {
	System, Only, Machines, Name, Guest string
}

// value: one case a real run attested on one system: what a fast check reads, the case and the hash of its bytes, and
// for a reader where and when, never read by a check.
type Row struct {
	Case    string `yaml:"case"`
	Hash    string `yaml:"hash"`
	Image   string `yaml:"image"`
	Release string `yaml:"release"`
	Version string `yaml:"version,omitempty"`
	Host    string `yaml:"host"`
	Runner  string `yaml:"runner"`
	At      string `yaml:"at"`
}

// invariant: a real run makes one throwaway guest of the system's image by today's engine, NAT only, hands it the
// cases and the runner, reads what each run said, and deletes the guest, pass or fail. Then each case the guest
// disagreed with is rewritten with what it said, every case it ran gets its row, and the pending list is what is left
// unattested. A rewritten or a refused case makes the run red; its cost is printed.
func (r run) attest(root string) error {
	image, known := images[r.System]
	switch {
	case !known:
		return fmt.Errorf("SYSTEM=%q: a real run attests one of %s", r.System, strings.Join(slices.Sorted(maps.Keys(images)), ", "))
	case r.Machines == "":
		return errors.New("MACHINES is unset: the command of today's engine that makes a throwaway guest (`machines create`) and deletes it (`machines delete`)")
	}
	if r.Name == "" {
		r.Name = "spwn-proof-" + strings.ReplaceAll(r.System, ".", "-") + "-" + time.Now().UTC().Format("20060102150405")
	}
	machines := strings.Fields(r.Machines)
	began := time.Now()
	binary := r.Guest
	if binary == "" {
		built, err := build(root, image.GOOS)
		if err != nil {
			return err
		}
		defer os.Remove(built)
		binary = built
	}
	stamp, err := imageOf(machines, image.Image)
	if err != nil {
		return err
	}
	made := time.Now()
	create := append(slices.Clone(machines), "machines", "create", r.Name, "--image", image.Image, "--network", "nat", "--for", "a real run of the fake systems, deleted at its end")
	if out, err := exec.Command(create[0], create[1:]...).CombinedOutput(); err != nil {
		deleted := remove(machines, r.Name)
		return fmt.Errorf("the guest %s was not made: %v\n%s%v", r.Name, err, out, deleted)
	}
	ran := time.Now()
	report, runErr := r.inside(root, machines, binary)
	deleting := time.Now()
	if err := remove(machines, r.Name); err != nil {
		return err
	}
	done := time.Now()
	fmt.Fprintf(os.Stderr, "cost: %s to build, %s to make the guest, %s to run, %s to delete it, %s in all\n",
		made.Sub(began).Round(time.Second), ran.Sub(made).Round(time.Second), deleting.Sub(ran).Round(time.Second), done.Sub(deleting).Round(time.Second), done.Sub(began).Round(time.Second))
	if runErr != nil {
		return runErr
	}
	host, _ := os.Hostname()
	commit, _ := exec.Command("git", "-C", root, "rev-parse", "HEAD").Output()
	meta := Row{Image: stamp, Release: report.Release, Host: host, Runner: strings.TrimSpace(string(commit)), At: time.Now().UTC().Format(time.RFC3339)}
	rewritten, err := apply(filepath.Join(root, folder), report, meta)
	if err != nil {
		return err
	}
	var red []string
	for _, file := range rewritten {
		red = append(red, file+": the real system said otherwise, and the case now says what it said: the model is held to it")
	}
	for _, file := range slices.Sorted(maps.Keys(report.Refused)) {
		red = append(red, file+": not run: "+report.Refused[file])
	}
	fmt.Fprintf(os.Stderr, "%s: %d cases attested, %d rewritten, %d not run\n", r.System, len(report.Cases), len(rewritten), len(report.Refused))
	if len(red) > 0 {
		return errors.New(strings.Join(red, "\n"))
	}
	return nil
}

// value: the runner built for the guest's platform, by the toolchain of the repository.
func build(root, goos string) (string, error) {
	out, err := os.CreateTemp("", "real-"+goos+"-")
	if err != nil {
		return "", err
	}
	out.Close()
	cmd := exec.Command("go", "build", "-o", out.Name(), "./"+folder+"/real")
	cmd.Dir, cmd.Env = root, append(os.Environ(), "GOOS="+goos, "GOARCH=arm64", "CGO_ENABLED=0")
	if said, err := cmd.CombinedOutput(); err != nil {
		return "", fmt.Errorf("the runner was not built for %s: %v\n%s", goos, err, said)
	}
	return out.Name(), nil
}

// value: the image a guest is made of, by its name and the version today's engine holds of it.
func imageOf(machines []string, name string) (string, error) {
	list := append(slices.Clone(machines), "images", "--json")
	out, err := exec.Command(list[0], list[1:]...).Output()
	if err != nil {
		return "", fmt.Errorf("the images of today's engine were not read: %w", err)
	}
	var read struct {
		Images []struct{ Name, Version string } `json:"images"`
	}
	if err := json.Unmarshal(out, &read); err != nil {
		return "", err
	}
	for _, image := range read.Images {
		if image.Name == name && image.Version != "" {
			return name + " " + image.Version, nil
		}
	}
	return "", fmt.Errorf("today's engine holds no built image %s", name)
}

func remove(machines []string, name string) error {
	del := append(slices.Clone(machines), "machines", "delete", name, "--confirm="+name)
	if out, err := exec.Command(del[0], del[1:]...).CombinedOutput(); err != nil {
		return fmt.Errorf("the guest %s was not deleted: %v\n%s", name, err, out)
	}
	return nil
}

// value: what the guest said, the cases and the runner handed to it as one archive on the standard input of its ssh,
// in a folder it makes and removes.
func (r run) inside(root string, machines []string, binary string) (Report, error) {
	var report Report
	ssh := append(slices.Clone(machines), "machines", "ssh", r.Name)
	line, err := exec.Command(ssh[0], ssh[1:]...).Output()
	if err != nil {
		return report, fmt.Errorf("the ssh of %s was not read: %w", r.Name, err)
	}
	words := strings.Fields(string(line))
	if len(words) < 2 || words[0] != "ssh" {
		return report, fmt.Errorf("the ssh of %s is %q, not an ssh command", r.Name, line)
	}
	nonce := make([]byte, 16)
	if _, err := rand.Read(nonce); err != nil {
		return report, err
	}
	said := r.Name + " " + hex.EncodeToString(nonce)
	mark := exec.Command(words[0], append(append([]string{"-o", "BatchMode=yes"}, words[1:]...), `umask 077 && printf '%s' '`+said+`' > `+marker)...)
	if out, err := mark.CombinedOutput(); err != nil {
		return report, fmt.Errorf("the guest %s was not marked as the runner's: %v\n%s", r.Name, err, out)
	}
	archive, err := pack(filepath.Join(root, folder), binary)
	if err != nil {
		return report, err
	}
	only := ""
	if r.Only != "" {
		only = " -only " + r.Only
	}
	script := `d="$(mktemp -d)" && tar -x -C "$d" && HOME="$d" "$d/real" guest -system ` + r.System + only + ` -marker '` + said + `' "$d"; s=$?; rm -rf "$d"; exit $s`
	args := append(append([]string{"-o", "BatchMode=yes"}, words[1:]...), script)
	cmd := exec.Command(words[0], args...)
	var stdout, stderr bytes.Buffer
	cmd.Stdin, cmd.Stdout, cmd.Stderr = bytes.NewReader(archive), &stdout, &stderr
	if err := cmd.Run(); err != nil {
		return report, fmt.Errorf("the cases did not run in %s: %v\n%s", r.Name, err, stderr.String())
	}
	if err := json.Unmarshal(stdout.Bytes(), &report); err != nil {
		return report, fmt.Errorf("the guest's report is unreadable: %w\n%s", err, stdout.String())
	}
	return report, nil
}

// value: the cases of every program with their fixtures, and the runner as `real`.
func pack(dir, binary string) ([]byte, error) {
	var buffer bytes.Buffer
	archive := tar.NewWriter(&buffer)
	add := func(name string, mode int64, body []byte) error {
		if err := archive.WriteHeader(&tar.Header{Name: name, Mode: mode, Size: int64(len(body)), Typeflag: tar.TypeReg}); err != nil {
			return err
		}
		_, err := archive.Write(body)
		return err
	}
	err := fs.WalkDir(os.DirFS(dir), "programs", func(name string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() || !strings.Contains(name, "/cases/") {
			return err
		}
		body, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return err
		}
		return add(name, 0o644, body)
	})
	if err != nil {
		return nil, err
	}
	body, err := os.ReadFile(binary)
	if err != nil {
		return nil, err
	}
	if err := add("real", 0o755, body); err != nil {
		return nil, err
	}
	if err := archive.Close(); err != nil {
		return nil, err
	}
	return buffer.Bytes(), nil
}

// invariant: a case the guest agreed with keeps its bytes; one it disagreed with keeps its description, its ground
// and its commands and gets each run's exit and streams as the guest said them, a moment as the framework's token.
// Each case the guest ran gets one row in the system's file, the hash of its bytes as they now are; the pending list
// is every case not attested on each system that has its program, in order.
func apply(dir string, report Report, meta Row) ([]string, error) {
	cases, err := systems.Read(os.DirFS(dir))
	if err != nil {
		return nil, err
	}
	file := filepath.Join(dir, rows, report.System+".yaml")
	attested, err := readRows(file)
	if err != nil {
		return nil, err
	}
	var rewritten []string
	for _, name := range slices.Sorted(maps.Keys(report.Cases)) {
		c, known := cases[name]
		if !known {
			return nil, fmt.Errorf("%s: the guest ran a case this tree does not have", name)
		}
		said := report.Cases[name]
		if !agrees(c, said) {
			if err := rewrite(filepath.Join(dir, name), c, said); err != nil {
				return nil, err
			}
			rewritten = append(rewritten, name)
		}
		raw, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return nil, err
		}
		row := meta
		row.Case, row.Hash, row.Version = name, hash(raw), report.Versions[programOf(name)]
		attested = slices.DeleteFunc(attested, func(old Row) bool { return old.Case == name })
		attested = append(attested, row)
	}
	slices.SortFunc(attested, func(a, b Row) int { return strings.Compare(a.Case, b.Case) })
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return nil, err
	}
	written, err := formatted(attested)
	if err != nil {
		return nil, err
	}
	if err := os.WriteFile(file, written, 0o644); err != nil {
		return nil, err
	}
	return rewritten, writePending(dir)
}

// value: the rows as the formatter of the repository writes YAML: a string that would read as another type is quoted
// once, in single quotes.
func formatted(attested []Row) ([]byte, error) {
	var doc yaml.Node
	if err := doc.Encode(attested); err != nil {
		return nil, err
	}
	var quote func(node *yaml.Node)
	quote = func(node *yaml.Node) {
		if plain := (yaml.Node{Kind: yaml.ScalarNode, Value: node.Value}); node.Kind == yaml.ScalarNode && node.Tag == "!!str" && plain.ShortTag() != "!!str" {
			node.Style = yaml.SingleQuotedStyle
		}
		for _, child := range node.Content {
			quote(child)
		}
	}
	quote(&doc)
	return yaml.Marshal(&doc)
}

func agrees(c systems.Case, said []Said) bool {
	if len(c.Runs) != len(said) {
		return false
	}
	for i, r := range c.Runs {
		if r.Exit != said[i].Exit || !systems.Same(r.Stdout, said[i].Stdout) || !systems.Same(r.Stderr, said[i].Stderr) {
			return false
		}
	}
	return true
}

func readRows(file string) ([]Row, error) {
	raw, err := os.ReadFile(file)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var read []Row
	if err := yaml.Unmarshal(raw, &read); err != nil {
		return nil, fmt.Errorf("%s: %w", file, err)
	}
	return read, nil
}

func hash(raw []byte) string {
	sum := sha256.Sum256(raw)
	return "sha256:" + hex.EncodeToString(sum[:])
}

// value: the pending list as the rows now say it: each case that some system having its program has no row for, at
// the hash of its bytes.
func writePending(dir string) error {
	cases, err := systems.Read(os.DirFS(dir))
	if err != nil {
		return err
	}
	held := map[string]bool{}
	for _, system := range systems.All() {
		read, err := readRows(filepath.Join(dir, rows, system.Name+".yaml"))
		if err != nil {
			return err
		}
		for _, row := range read {
			held[system.Name+" "+row.Case+" "+row.Hash] = true
		}
	}
	var waiting []string
	for _, name := range slices.Sorted(maps.Keys(cases)) {
		raw, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return err
		}
		for _, system := range systems.All() {
			if system.Runs(programOf(name), cases[name]) && !held[system.Name+" "+name+" "+hash(raw)] {
				waiting = append(waiting, name)
				break
			}
		}
	}
	text := strings.Join(waiting, "\n")
	if text != "" {
		text += "\n"
	}
	return os.WriteFile(filepath.Join(dir, pending), []byte(text), 0o644)
}

// value: a moment as a program prints one, to the second, and the token of the shared framework a case writes for it.
var (
	moment = regexp.MustCompile(`[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z`)
	token  = "{{iso8601}}"
)

// value: a case with its runs written again from what the guest said, all it held before its runs kept as it was.
func rewrite(file string, c systems.Case, said []Said) error {
	raw, err := os.ReadFile(file)
	if err != nil {
		return err
	}
	head, _, found := strings.Cut(string(raw), "\nruns:\n")
	if !found {
		return fmt.Errorf("%s: a case ends with its runs", file)
	}
	text := []string{head, "runs:"}
	for i, r := range c.Runs {
		command, err := yaml.Marshal(r.Command)
		if err != nil {
			return err
		}
		text = append(text, "    - command: "+strings.TrimSuffix(string(command), "\n"))
		text = append(text, block("stdin", r.Stdin)...)
		text = append(text, fmt.Sprintf("      exit: %d", said[i].Exit))
		text = append(text, block("stdout", moment.ReplaceAllString(said[i].Stdout, token))...)
		text = append(text, block("stderr", moment.ReplaceAllString(said[i].Stderr, token))...)
	}
	return os.WriteFile(file, []byte(strings.Join(text, "\n")+"\n"), 0o644)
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
