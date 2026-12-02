package main

import (
	"archive/tar"
	"bytes"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"spwn.sh/specs/systems"
)

const (
	tartCase = "description: version\nenv:\n    - HOME=$WORKDIR\n    - TART_HOME=$WORKDIR/.tart\nruns:\n    - command: --version\n      exit: 0\n      stdout: |\n          2.42.0\n"
	gitCase  = "description: set then get\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: config --global commit.gpgsign true\n      exit: 0\n    - command: config --global --get commit.gpgsign\n      exit: 0\n      stdout: |\n          true\n"
	tartName = "programs/tart/cases/version.spec.yaml"
	gitName  = "programs/git/cases/set-then-get.spec.yaml"
)

// value: a folder of the fake systems with one case of tart, a program of the Mac alone, and one of git, which both
// systems have, each waiting on its line.
func tree(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	for name, body := range map[string]string{tartName: tartCase, gitName: gitCase, pending: gitName + "\n" + tartName + "\n"} {
		if err := os.MkdirAll(filepath.Dir(filepath.Join(dir, name)), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func read(t *testing.T, dir, name string) string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

var meta = Row{Image: "base-macos 26.6.2", Release: "macOS 26.6.2", Host: "mini", Runner: "abc", At: "2026-11-30T03:00:00Z"}

func TestACaseTheGuestAgreedWithKeepsItsBytesAndLeavesThePendingListOnceEachSystemAttestedIt(t *testing.T) {
	dir := tree(t)
	rewritten, err := apply(dir, Report{System: "macos", Versions: map[string]string{"tart": "2.42.0"}, Cases: map[string][]Said{tartName: {{Exit: 0, Stdout: "2.42.0\n"}}}}, meta)
	if err != nil || len(rewritten) != 0 {
		t.Fatalf("rewritten %v, %v", rewritten, err)
	}
	if got := read(t, dir, tartName); got != tartCase {
		t.Errorf("an agreed case was written again:\n%s", got)
	}
	if got := read(t, dir, pending); got != gitName+"\n" {
		t.Errorf("pending: %q", got)
	}
	rows, err := readRows(filepath.Join(dir, rows, "macos.yaml"))
	if err != nil || len(rows) != 1 || rows[0].Case != tartName || rows[0].Hash != hash([]byte(tartCase)) || rows[0].Version != "2.42.0" || rows[0].Image != meta.Image {
		t.Errorf("rows %+v, %v", rows, err)
	}
	want := "- case: " + tartName + "\n  hash: " + hash([]byte(tartCase)) + "\n  image: base-macos 26.6.2\n  release: macOS 26.6.2\n  version: 2.42.0\n  host: mini\n  runner: abc\n  at: '2026-11-30T03:00:00Z'\n"
	if got := read(t, dir, "attested/macos.yaml"); got != want {
		t.Errorf("the rows are not written as the formatter of the repository writes them:\n%s", got)
	}
}

func TestACaseTheGuestDisagreedWithSaysWhatTheGuestSaidAndIsAttestedAsItNowIs(t *testing.T) {
	dir := tree(t)
	said := Report{System: "ubuntu-24.04", Cases: map[string][]Said{gitName: {{Exit: 0}, {Exit: 0, Stdout: "yes\n", Stderr: "at 2026-11-30T02:11:09Z\n"}}}}
	rewritten, err := apply(dir, said, meta)
	if err != nil || !slices.Equal(rewritten, []string{gitName}) {
		t.Fatalf("rewritten %v, %v", rewritten, err)
	}
	want := strings.Replace(gitCase, "          true\n", "          yes\n      stderr: |\n          at {{iso8601}}\n", 1)
	got := read(t, dir, gitName)
	if got != want {
		t.Errorf("got\n%s\nwant\n%s", got, want)
	}
	rows, _ := readRows(filepath.Join(dir, rows, "ubuntu-24.04.yaml"))
	if len(rows) != 1 || rows[0].Hash != hash([]byte(want)) {
		t.Errorf("rows %+v", rows)
	}
	if got := read(t, dir, pending); got != gitName+"\n"+tartName+"\n" {
		t.Errorf("a case attested on one system of the two that have git left the list: %q", got)
	}
	macos := Report{System: "macos", Cases: map[string][]Said{gitName: {{Exit: 0}, {Exit: 0, Stdout: "yes\n", Stderr: "at 2026-11-30T02:12:00Z\n"}}}}
	if rewritten, err := apply(dir, macos, meta); err != nil || len(rewritten) != 0 {
		t.Fatalf("rewritten %v, %v", rewritten, err)
	}
	if got := read(t, dir, pending); got != tartName+"\n" {
		t.Errorf("pending: %q", got)
	}
}

func TestACaseOfAProgramBothSystemsHaveWaitsUntilEachAttestedIt(t *testing.T) {
	dir := tree(t)
	said := map[string][]Said{gitName: {{Exit: 0}, {Exit: 0, Stdout: "true\n"}}}
	if _, err := apply(dir, Report{System: "macos", Cases: said}, meta); err != nil {
		t.Fatal(err)
	}
	if got := read(t, dir, pending); got != gitName+"\n"+tartName+"\n" {
		t.Errorf("a git case attested on macos alone left the list: %q", got)
	}
}

func TestACaseEditedAfterItsRunWaitsAgain(t *testing.T) {
	dir := tree(t)
	if _, err := apply(dir, Report{System: "macos", Cases: map[string][]Said{tartName: {{Exit: 0, Stdout: "2.42.0\n"}}}}, meta); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, tartName), []byte(strings.Replace(tartCase, "version", "the version", 1)), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := writePending(dir); err != nil {
		t.Fatal(err)
	}
	if got := read(t, dir, pending); got != gitName+"\n"+tartName+"\n" {
		t.Errorf("pending: %q", got)
	}
}

// value: today's engine as a script that writes each of its arguments to a log, makes no guest when told to fail at
// a step, and an `ssh` that never reaches one.
func engine(t *testing.T, failing string) (machines, log string) {
	t.Helper()
	dir := t.TempDir()
	log = filepath.Join(dir, "log")
	script := "#!/bin/sh\necho \"$*\" >> " + log + "\n" +
		"case \"$1 $2\" in\n" +
		"  'images --json') echo '{\"images\":[{\"name\":\"base-ubuntu\",\"version\":\"2026.11.22\"}]}' ;;\n" +
		"  'machines ssh') echo 'ssh nowhere' ;;\n" +
		"esac\n" +
		"[ \"$1 $2\" = '" + failing + "' ] && exit 1\nexit 0\n"
	machines = filepath.Join(dir, "engine")
	if err := os.WriteFile(machines, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "ssh"), []byte("#!/bin/sh\nexit 255\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	return machines, log
}

func TestTheGuestIsDeletedWhenItWasNotMadeAndWhenItsCasesDidNotRun(t *testing.T) {
	for _, failing := range []string{"machines create", "machines ssh", "never"} {
		machines, log := engine(t, failing)
		root := t.TempDir()
		r := run{System: "ubuntu-24.04", Machines: machines, Name: "spwn-proof-ubuntu-24-04-test", Guest: machines}
		if err := r.attest(root); err == nil {
			t.Errorf("%s: a run whose guest said nothing passed", failing)
		}
		if got := read(t, filepath.Dir(log), "log"); !strings.Contains(got, "machines delete spwn-proof-ubuntu-24-04-test --confirm=spwn-proof-ubuntu-24-04-test\n") {
			t.Errorf("%s: the guest was left behind:\n%s", failing, got)
		}
	}
}

func TestAGuestIsMadeNATOnlyOfTheSystemsImage(t *testing.T) {
	machines, log := engine(t, "never")
	r := run{System: "ubuntu-24.04", Machines: machines, Name: "spwn-proof-ubuntu-24-04-test", Guest: machines}
	_ = r.attest(t.TempDir())
	if got := read(t, filepath.Dir(log), "log"); !strings.Contains(got, "machines create spwn-proof-ubuntu-24-04-test --image base-ubuntu --network nat ") {
		t.Errorf("got:\n%s", got)
	}
}

func TestTheGuestIsHandedEveryCaseWithItsFixturesAndTheRunnerWholly(t *testing.T) {
	dir := tree(t)
	fixture := "programs/git/cases/__fixtures__/signed/.gitconfig"
	if err := os.MkdirAll(filepath.Dir(filepath.Join(dir, fixture)), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, fixture), []byte("[commit]\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	archive, err := pack(dir, filepath.Join(dir, pending))
	if err != nil {
		t.Fatal(err)
	}
	if end := archive[max(0, len(archive)-1024):]; len(archive)%512 != 0 || !bytes.Equal(end, make([]byte, 1024)) {
		t.Errorf("the archive does not end with the two empty blocks a tar reader waits for: %d bytes", len(archive))
	}
	reader := tar.NewReader(bytes.NewReader(archive))
	var names []string
	for {
		header, err := reader.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatalf("the archive ends early, after %v: %v", names, err)
		}
		names = append(names, header.Name)
	}
	if want := []string{fixture, gitName, tartName, "real"}; !slices.Equal(names, want) {
		t.Errorf("got %v, want %v", names, want)
	}
}

func TestTheGuestHalfStartedOutsideAGuestTheRunnerMadeRefusesBeforeAnyCaseRuns(t *testing.T) {
	err := dispatch([]string{"guest", "-system", "ubuntu-24.04", tree(t)})
	if want := "refused: " + marker + " does not hold what the runner wrote when it made this guest, so this is not a guest of a real run"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
}

// value: a `sudo` on the PATH that writes each run it is asked for to a log and runs nothing.
func sudo(t *testing.T) (log string) {
	t.Helper()
	dir := t.TempDir()
	log = filepath.Join(dir, "sudo.log")
	if err := os.WriteFile(filepath.Join(dir, "sudo"), []byte("#!/bin/sh\necho \"$*\" >> "+log+"\nexit 0\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	return log
}

const rootCase = "description: install as root\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: -n apt-get install -y -qq git\n      exit: 0\n"

func TestTheHostRefusesACaseRunAsRootAndNeverCallsSudo(t *testing.T) {
	log := sudo(t)
	dir := tree(t)
	name := filepath.Join(dir, "programs/sudo/cases/install-as-root.spec.yaml")
	if err := os.MkdirAll(filepath.Dir(name), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(name, []byte(rootCase), 0o644); err != nil {
		t.Fatal(err)
	}
	err := dispatch([]string{"guest", "-system", "ubuntu-24.04", "-marker", "g 1", dir})
	if want := "refused: " + marker + " does not hold what the runner wrote when it made this guest, so this is not a guest of a real run"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
	if _, err := os.Stat(log); !os.IsNotExist(err) {
		t.Errorf("sudo was called on the host: %v", err)
	}
}

func TestARunAsRootOutsideAMarkedGuestIsRefusedBeforeAnyRun(t *testing.T) {
	log := sudo(t)
	cases, err := systems.Read(os.DirFS("../"))
	if err != nil {
		t.Fatal(err)
	}
	file := "programs/sudo/cases/apt-get-install-of-a-held-package.spec.yaml"
	_, err = runCase(marked{}, "../", file, "sudo", cases[file])
	if want := "`apt-get install -y -qq tailscale` runs as root, which only a guest the runner marked does"; err == nil || err.Error() != want {
		t.Errorf("got %v, want %q", err, want)
	}
	if _, err := command(marked{sudo: []string{"sudo", "-n"}}, "sudo", []string{"apt-get", "install"}); err == nil {
		t.Error("a sudo that may ask for a password was run")
	}
	if err := prepare(marked{}, "ubuntu-24.04"); err == nil || !strings.Contains(err.Error(), "only a guest the runner marked does") {
		t.Errorf("the guest's preparation ran outside a marked guest: %v", err)
	}
	if _, err := os.Stat(log); !os.IsNotExist(err) {
		t.Errorf("sudo was called outside a marked guest: %v", err)
	}
	in := marked{sudo: []string{"sudo", "-n"}}
	if got, _ := asRoot(in, []string{"apt-get", "install"}); !slices.Equal(got, []string{"sudo", "-n", "apt-get", "install"}) {
		t.Errorf("a marked guest runs as root by %v", got)
	}
}

func TestTheGuestHalfRunsOnlyInAMarkedGuestOfItsSystemFromAHomeUnderTheTemporaryFolder(t *testing.T) {
	temp := t.TempDir()
	home := filepath.Join(temp, "run")
	if err := os.Mkdir(home, 0o755); err != nil {
		t.Fatal(err)
	}
	marked := here{System: "ubuntu-24.04", Said: "g 1", Written: "g 1", GOOS: "linux", Release: "Ubuntu 24.04.5 LTS", Home: home, Temp: temp}
	if err := refuse(marked); err != nil {
		t.Fatalf("a marked guest was refused: %v", err)
	}
	for name, h := range map[string]here{
		"no marker":         {System: "ubuntu-24.04", Said: "g 1", GOOS: "linux", Release: "Ubuntu 24.04.5 LTS", Home: home, Temp: temp},
		"another run's":     {System: "ubuntu-24.04", Said: "g 1", Written: "g 2", GOOS: "linux", Release: "Ubuntu 24.04.5 LTS", Home: home, Temp: temp},
		"nothing said":      {System: "ubuntu-24.04", GOOS: "linux", Release: "Ubuntu 24.04.5 LTS", Home: home, Temp: temp},
		"the owner's Mac":   {System: "ubuntu-24.04", Said: "g 1", Written: "g 1", GOOS: "darwin", Release: "macOS 27.2", Home: home, Temp: temp},
		"another release":   {System: "ubuntu-24.04", Said: "g 1", Written: "g 1", GOOS: "linux", Release: "Ubuntu 22.04.4 LTS", Home: home, Temp: temp},
		"a person's home":   {System: "macos", Said: "g 1", Written: "g 1", GOOS: "darwin", Release: "macOS 26.6.2", Home: t.TempDir(), Temp: temp},
		"the temp folder":   {System: "macos", Said: "g 1", Written: "g 1", GOOS: "darwin", Release: "macOS 26.6.2", Home: temp, Temp: temp},
		"no home":           {System: "macos", Said: "g 1", Written: "g 1", GOOS: "darwin", Release: "macOS 26.6.2", Temp: temp},
		"an unknown system": {System: "debian-13", Said: "g 1", Written: "g 1", GOOS: "linux", Release: "Debian 13", Home: home, Temp: temp},
	} {
		if err := refuse(h); err == nil {
			t.Errorf("%s: not refused", name)
		}
	}
}

func TestTheFolderACaseRanFromIsWrittenBackAsTheWordOfItsEnvironment(t *testing.T) {
	if got := worded("/tmp/case-1/.npm\n", "/tmp/case-1"); got != "$WORKDIR/.npm\n" {
		t.Errorf("got %q", got)
	}
}

func TestARunNamesWhatItNeeds(t *testing.T) {
	for r, want := range map[run]string{
		{System: "debian-13", Machines: "x"}: `SYSTEM="debian-13": a real run attests one of macos, ubuntu-24.04`,
		{System: "macos"}:                    "MACHINES is unset: the command of today's engine that makes a throwaway guest (`machines create`) and deletes it (`machines delete`)",
	} {
		if err := r.attest(t.TempDir()); err == nil || err.Error() != want {
			t.Errorf("%+v: got %v, want %q", r, err, want)
		}
	}
}
