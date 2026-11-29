package specs_test

import (
	"bytes"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

const root = "../../.."

// value: a stand-in for the `tart` program, one file per machine beside it: the story runs the built binary with
// its real adapters, and nothing below them is a machine.
const tart = `#!/bin/sh
machines="$(dirname "$0")/machines"
case "$1" in
list)
	printf '['
	separator=''
	for machine in "$machines"/*; do
		[ -e "$machine" ] || continue
		printf '%s{"Name":"%s","State":"%s"}' "$separator" "$(basename "$machine")" "$(cat "$machine")"
		separator=','
	done
	printf ']\n'
	;;
run) printf running > "$machines/$3" ;;
delete) rm "$machines/$2" ;;
esac
`

type step struct {
	does   string
	args   []string
	exit   int
	stdout string
	stderr string
}

// invariant: one story crosses every brick the program lists, through the built binary and nothing else: a machine
// is started, an agent placed on it, a setting set and read back, each slot filled its way, the machine deleted.
func TestOneStoryAcrossTheBricks(t *testing.T) {
	work := t.TempDir()
	binary := filepath.Join(work, "spwn-next")
	build := exec.Command("go", "build", "-o", binary, "./apps/spwn/spwn-next")
	build.Dir, build.Env = root, append(os.Environ(), "GOWORK=off")
	if out, err := build.CombinedOutput(); err != nil {
		t.Fatalf("the program does not build: %v\n%s", err, out)
	}
	project, host := filepath.Join(work, "project"), filepath.Join(work, "host")
	if err := os.CopyFS(filepath.Join(project, "store"), os.DirFS(filepath.Join(root, "store"))); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(host, "machines"), 0o755); err != nil {
		t.Fatal(err)
	}
	for name, content := range map[string]string{"tart": tart, "machines/dev": "stopped"} {
		if err := os.WriteFile(filepath.Join(host, name), []byte(content), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	story := []step{
		{"the fleet holds one machine, stopped", []string{"machines", "list"}, 0, "dev  stopped\n", ""},
		{"an agent is refused a stopped machine, and told the repair", []string{"agents", "place", "ada", "dev"}, 2, "",
			"error: agents.machine-stopped: dev\n  the machine is not running, and an agent works only on a running machine\n  repair: start it with `machines start <machine>`, then place the agent again\n"},
		{"the machine is started", []string{"machines", "start", "dev"}, 0, "name: dev\nstate: running\n", ""},
		{"the agent is placed", []string{"agents", "place", "ada", "dev"}, 0, "agent: ada\nmachine: dev\n", ""},
		{"a setting the store declares is set", []string{"settings", "set", "dev", "timezone", "utc"}, 0,
			"machine: dev\nname: timezone\nvalue: utc\neffect: kept\n", ""},
		{"and read back", []string{"settings", "get", "dev", "timezone", "--json"}, 0, `{"machine":"dev","name":"timezone","value":"utc"}` + "\n", ""},
		{"a setting a brick fills by code is set", []string{"settings", "set", "dev", "git-signing", "on"}, 0,
			"machine: dev\nname: git-signing\nvalue: on\neffect: commits made on dev are signed with its account\n", ""},
		{"a setting of no machine is refused", []string{"settings", "set", "ghost", "timezone", "utc"}, 2, "",
			"error: settings.no-machine: ghost\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"},
		{"deleting the machine lists the loss and stops", []string{"machines", "delete", "dev"}, 2, "",
			"error: confirmation.needed: the machine dev, its disk and everything on it\n  the call destroys what is named above, and nothing confirmed it\n  repair: read what is lost, then run it again with --yes\n"},
		{"with the word, it is deleted", []string{"machines", "delete", "dev", "--yes"}, 0, "name: dev\n", ""},
		{"and its settings answer no machine", []string{"settings", "get", "dev", "timezone"}, 2, "",
			"error: settings.no-machine: dev\n  this host has no machine of that name\n  repair: run `machines list` to read the names\n"},
	}
	for _, s := range story {
		var stdout, stderr bytes.Buffer
		run := exec.Command(binary, s.args...)
		run.Dir, run.Stdout, run.Stderr = project, &stdout, &stderr
		run.Env = append(os.Environ(), "PATH="+host+string(os.PathListSeparator)+os.Getenv("PATH"))
		exit := 0
		var exited *exec.ExitError
		if err := run.Run(); errors.As(err, &exited) {
			exit = exited.ExitCode()
		} else if err != nil {
			t.Fatal(err)
		}
		if exit != s.exit || stdout.String() != s.stdout || stderr.String() != s.stderr {
			t.Fatalf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", s.does, exit, s.exit, stdout.String(), s.stdout, stderr.String(), s.stderr)
		}
	}
}
