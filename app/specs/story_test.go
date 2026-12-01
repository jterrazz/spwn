package specs_test

import (
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"

	mac "spwn.sh/core/machine/machine/specs/replaced"
)

type step struct {
	does   string
	args   []string
	exit   int
	stdout string
	stderr string
}

// value: the programs found inside the machine of the story. `npm` is signed out until `npm login`, which prints a
// code; `gh` holds a sign-in that no longer works; the disk is nearly full; its four processors have eight things to
// run, and half of its memory is free; its kernel is Linux, which wrote and received a constant amount; its one
// listener is ssh, on every interface; and it has no `pmset` and no `launchctl`, as no Linux has, whatever system the
// proof runs on.
var inside = map[string]string{
	"uname":     "echo Linux\n",
	"ss":        "echo 'LISTEN 0 4096 0.0.0.0:22 0.0.0.0:*'\n",
	"pmset":     "echo 'sh: pmset: not found' >&2\nexit 127\n",
	"launchctl": "echo 'sh: launchctl: not found' >&2\nexit 127\n",
	"npm": `signed="$(dirname "$0")/signed"
case "$1" in
whoami) [ -e "$signed" ] && echo ada@example.com || { echo 'npm error code ENEEDAUTH' >&2; exit 1; } ;;
login) touch "$signed"; echo 1A2B-3C4D ;;
esac
`,
	"gh":  "echo 'HTTP 401: Bad credentials (https://api.github.com/user)' >&2\nexit 1\n",
	"git": "exit 0\n",
	"df":  "echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'\necho '/dev/disk1 10485760 9728000 757760 93% /'\n",
	"cat": `case "$1" in
/proc/loadavg) echo '8.00 4.00 2.00 3/200 4242' ;;
/proc/meminfo) printf 'MemTotal: 8192 kB\nMemAvailable: 4096 kB\n' ;;
/proc/diskstats) echo '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0' ;;
/proc/net/dev) printf 'Inter-|\n face |\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n' ;;
esac
`,
	"nproc": "echo 4\n",
}

// value: what one beat of the clock answers, on a call no presenter draws yet: its document, as data.
const beat = `{"data":{"machine":"dev","jobs":["machinefile.nightly","activity.sample","awake.guard","ports.tailnet"]},"citation":null,"machine":null}` + "\n"

// invariant: one story crosses the core and every extension the program lists, through the built binary and nothing
// else: the program is opened as Spwn Next opens it, its engine in the project and its stdin held by the proof, and
// each command asks it from a folder of its own. The machines are the released Spwn's, which the program lists and
// logs into and never starts or deletes: no agent is placed and no setting is set on it, its pages and its overview
// are read, a setting an extension gives is known to the core; then the stdin is closed, and the engine ends cleanly.
func TestOneStoryAcrossTheProgram(t *testing.T) {
	binary := build(t, root)
	home, project := homed(t), t.TempDir()
	released := mac.Programs(t, home, map[string]string{"dev": "running", "lab": "stopped"}, inside)
	hypervisor := filepath.Join(released, "tart-ran")
	if err := os.WriteFile(filepath.Join(released, "tart"), []byte("#!/bin/sh\n: > '"+hypervisor+"'\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	adds := []string{"PATH=" + released + ":" + os.Getenv("PATH"), "SPWN_STORAGE_NEARLY_FULL=8", "SPWN_ACTIVITY_EVERY=0"}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, project, home, stdin, []string{"internal", "engine"}, adds...)
		return exit, stderr
	})
	opened := func() bool {
		exit, _, _ := told(t, binary, t.TempDir(), home, nil, []string{"status"}, adds...)
		return exit == 0
	}
	if !soon(10*time.Second, opened) {
		t.Fatal("the engine never opened")
	}
	story := []step{
		{"the fleet holds the released Spwn's two machines, one running", []string{"machines", "list"}, 0, "dev\trunning\nlab\tstopped\n", ""},
		{"a machine the released Spwn runs is never started here", []string{"machines", "start", "lab"}, 2, "",
			released1("lab")},
		{"no agent is placed on the machine the released Spwn runs, before anything is asked of it", []string{"agents", "start", "ada", "dev"}, 2, "",
			"the machine is still run by the released Spwn, so nothing acts on it before the swap: agents.start\n  repair: do it from the released Spwn; --plan still says what it would do\n"},
		{"the machine says its pages, the core's own first, each one blocks", []string{"machines", "show", "dev", "--json"}, 0,
			`{"data":{"name":"dev","state":"running","pages":[` +
				`{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},` +
				`{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"},` +
				`{"id":"sign-ins","title":"Sign-ins","icon":"key","order":4,"pattern":"table","call":"accounts.list"},` +
				`{"id":"activity","title":"Activity","icon":"pulse","order":1,"pattern":"dashboard","call":"activity.show"},` +
				`{"id":"awake","title":"Awake","icon":"sun","order":5,"pattern":"dashboard","call":"awake.show"},` +
				`{"id":"automations","title":"Automations","icon":"layers","order":6,"pattern":"table","call":"automations.list"},` +
				`{"id":"ports","title":"Ports","icon":"arrows","order":3,"pattern":"table","call":"ports.list"},` +
				`{"id":"storage","title":"Storage","icon":"database","order":2,"pattern":"dashboard","call":"storage.show"}]},"citation":null,"machine":null}` + "\n", ""},
		{"a sign-in on the machine, which the released Spwn runs, is refused before the provider is asked", []string{"accounts", "sign-in", "--on", "dev", "npm"}, 2, "",
			"the machine is still run by the released Spwn, so nothing acts on it before the swap: accounts.sign-in\n  repair: do it from the released Spwn; --plan still says what it would do\n"},
		{"the answer its page is drawn from says npm is still signed out", []string{"accounts", "list", "--on", "dev", "--json"}, 0,
			`{"data":{"machine":"dev","signins":[{"provider":"gh","label":"GitHub","state":"expired","who":""},{"provider":"npm","label":"npm","state":"signed-out","who":""}]},"citation":null,"machine":"dev"}` + "\n", ""},
		{"the clock beats, and the job of an extension samples the machine", []string{"engine", "beat", "dev"}, 0, beat, ""},
		{"it beats again", []string{"engine", "beat", "dev"}, 0, beat, ""},
		{"and a third time: the core has kept three samples for the extension", []string{"engine", "beat", "dev"}, 0, beat, ""},
		{"the menu bar reads the line of every page that says one", []string{"overview", "brief", "--on", "dev"}, 0,
			`{"data":{"machine":"dev","lines":[{"page":"activity","title":"Activity","says":"200% busy"},{"page":"awake","title":"Awake","says":"Follows its Mac"},{"page":"ports","title":"Ports","says":"Nothing shared"}]},"citation":null,"machine":"dev"}` + "\n", ""},
		{"the overview says what the checks of every extension found, as the needs brick read and ranked them", []string{"overview", "read", "--on", "dev", "--json"}, 0,
			`{"data":{"machine":"dev","needs":[` +
				`{"id":"3ce91560","check":"expired","tone":"warn","says":"the sign-in to GitHub has expired","repair":"run ` + "`accounts sign-in dev gh`" + `","fixes":false,"unread":false},` +
				`{"id":"f0ce25c3","check":"overloaded","tone":"warn","says":"dev is overloaded: its last 3 samples keep more than 90% of its processors busy","repair":"run ` + "`activity show dev`" + `, then stop what works too hard on it","fixes":false,"unread":false},` +
				`{"id":"2a5ca54f","check":"nearly-full","tone":"warn","says":"dev is nearly full: 740 MB free of 10240","repair":"run ` + "`storage free dev`" + `","fixes":false,"unread":false}],` +
				`"lines":[{"page":"activity","title":"Activity","says":"200% busy"},{"page":"awake","title":"Awake","says":"Follows its Mac"},{"page":"ports","title":"Ports","says":"Nothing shared"}]},"citation":null,"machine":"dev"}` + "\n", ""},
		{"the effect of a plugin of the store is a setting the core knows", []string{"settings", "show", "--on", "dev", "git-signing"}, 2, "",
			"the setting was never set on this machine: git-signing\n  repair: set it first with `settings set`\n"},
		{"and setting it on the machine the released Spwn runs is refused before it runs", []string{"settings", "set", "--on", "dev", "git-signing", "on"}, 2, "",
			"the machine is still run by the released Spwn, so nothing acts on it before the swap: settings.set\n  repair: do it from the released Spwn; --plan still says what it would do\n"},
		{"a call of an extension on no machine is refused in the words of the API", []string{"storage", "show", "--on", "ghost"}, 2, "",
			"this host has no machine of that name: ghost\n  repair: run `machines list` to read the names\n"},
		{"deleting the machine lists the loss and stops", []string{"machines", "delete", "dev"}, 2, "",
			"the call destroys what is named above, and its name was not typed again to confirm it: the machine dev, its disk and everything on it\n  repair: read what is lost, then run it again with --confirm and that name\n"},
		{"with its name, it is still the released Spwn's to delete", []string{"machines", "delete", "dev", "--confirm", "dev"}, 2, "",
			released1("dev")},
	}
	for _, s := range story {
		exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, s.args, adds...)
		if exit != s.exit || stdout != s.stdout || stderr != s.stderr {
			t.Fatalf("%s:\n exit %d, want %d\n stdout %q\n   want %q\n stderr %q\n   want %q", s.does, exit, s.exit, stdout, s.stdout, stderr, s.stderr)
		}
	}
	if exit, stderr := closed(); exit != 0 {
		t.Errorf("the engine did not end cleanly at the end of its stdin: exit %d\n%s", exit, stderr)
	}
	if _, err := os.Stat(hypervisor); err == nil {
		t.Error("the program ran the `tart` of its PATH: no program of this tree runs a hypervisor")
	}
}
