package specs_test

import (
	"bytes"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"spwn.sh/core/machine/machine/specs/standin"
)

const root = "../.."

type step struct {
	does   string
	args   []string
	exit   int
	stdout string
	stderr string
}

// value: the programs found inside the machine of the story. `npm` is signed out until `npm login`, which prints a
// code; `gh` holds a sign-in that no longer works; the disk is nearly full; its four processors have eight things to
// run.
var inside = map[string]string{
	"npm": `signed="$(dirname "$0")/signed"
case "$1" in
whoami) [ -e "$signed" ] && echo ada@example.com || exit 1 ;;
login) touch "$signed"; echo 1A2B-3C4D ;;
esac
`,
	"gh":    "exit 4\n",
	"git":   "exit 0\n",
	"df":    "echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'\necho '/dev/disk1 10485760 9728000 757760 93% /'\n",
	"cat":   "echo '8.00 4.00 2.00 3/200 4242'\n",
	"nproc": "echo 4\n",
}

func build(t *testing.T, tree string) string {
	t.Helper()
	binary := filepath.Join(t.TempDir(), "spwn")
	command := exec.Command("go", "build", "-o", binary, "./app/cli")
	command.Dir, command.Env = tree, append(os.Environ(), "GOWORK=off")
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("the program does not build: %v\n%s", err, out)
	}
	return binary
}

// value: what one beat of the clock answers, on a call no presenter draws yet: its document, as data.
const beat = `{"data":{"machine":"dev","jobs":["activity.sample"]},"citation":null}` + "\n"

// invariant: one story crosses the core and every extension the program lists, through the built binary and nothing
// else: a machine is started, an agent placed on it, the machine signed in, its pages and its overview read, a
// setting an extension gives set by the core, the machine deleted.
func TestOneStoryAcrossTheProgram(t *testing.T) {
	binary := build(t, root)
	home, project := t.TempDir(), t.TempDir()
	hypervisor := standin.Hypervisor(t, map[string]string{"dev": "stopped"}, inside)
	story := []step{
		{"the fleet holds one machine, stopped", []string{"machines", "list"}, 0, "dev\tstopped\n", ""},
		{"an agent is refused a stopped machine, and told the repair", []string{"agents", "start", "ada", "dev"}, 2, "",
			"the machine is not running, and an agent works only on a running machine: dev\n  repair: start it with `machines start <machine>`, then place the agent again\n"},
		{"the machine is started", []string{"machines", "start", "dev"}, 0, "name\tdev\nstate\trunning\n", ""},
		{"the agent is placed", []string{"agents", "start", "ada", "dev"}, 0, `{"data":{"agent":"ada","machine":"dev"},"citation":null}` + "\n", ""},
		{"the machine says its pages, the core's own first, each one blocks or the code it names", []string{"machines", "show", "dev", "--json"}, 0,
			`{"data":{"name":"dev","state":"running","pages":[` +
				`{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read","code":"overview"},` +
				`{"id":"sign-ins","title":"Sign-ins","icon":"key","order":4,"pattern":"table","call":"accounts.list"},` +
				`{"id":"activity","title":"Activity","icon":"pulse","order":1,"pattern":"dashboard","call":"activity.show","code":"activity"},` +
				`{"id":"storage","title":"Storage","icon":"database","order":2,"pattern":"dashboard","call":"storage.show"}]},"citation":null}` + "\n", ""},
		{"the machine is signed in, and the code its provider asks for is answered", []string{"accounts", "sign-in", "dev", "npm"}, 0,
			`{"data":{"machine":"dev","provider":"npm","code":"1A2B-3C4D"},"citation":null}` + "\n", ""},
		{"the answer its page is drawn from says so", []string{"accounts", "list", "dev", "--json"}, 0,
			`{"data":{"machine":"dev","signins":[{"provider":"gh","label":"GitHub","state":"expired","who":""},{"provider":"npm","label":"npm","state":"signed-in","who":"a…@example.com"}]},"citation":null}` + "\n", ""},
		{"the clock beats, and the job of an extension samples the machine", []string{"engine", "beat", "dev"}, 0, beat, ""},
		{"it beats again", []string{"engine", "beat", "dev"}, 0, beat, ""},
		{"and a third time: the core has kept three samples for the extension", []string{"engine", "beat", "dev"}, 0, beat, ""},
		{"the menu bar reads the line of every page that says one", []string{"overview", "brief", "dev"}, 0,
			`{"data":{"machine":"dev","lines":[{"page":"activity","title":"Activity","says":"200% busy, 200% at its peak"}]},"citation":null}` + "\n", ""},
		{"the overview reads the checks of every extension", []string{"overview", "read", "dev", "--json"}, 0,
			`{"data":{"machine":"dev","findings":[` +
				`{"check":"expired","says":"the sign-in to GitHub has expired","repair":"run ` + "`accounts sign-in dev gh`" + `"},` +
				`{"check":"overloaded","says":"dev is overloaded: its last 3 samples keep more than 90% of its processors busy","repair":"run ` + "`activity show dev`" + `, then stop what works too hard on it"},` +
				`{"check":"nearly-full","says":"dev is nearly full: 740 MB free of 10240","repair":"run ` + "`storage free dev`" + `"}]},"citation":null}` + "\n", ""},
		{"the effect of a plugin of the store is run by the core", []string{"settings", "set", "dev", "git-signing", "on"}, 0,
			`{"data":{"machine":"dev","name":"git-signing","value":"on","effect":"make the folder the signing is written in, then sign with the machine's own key, then sign every commit, then read the signing after the user's own keys"},"citation":null}` + "\n", ""},
		{"a call of an extension on no machine is refused in the words of the API", []string{"storage", "show", "ghost"}, 2, "",
			"this host has no machine of that name: ghost\n  repair: run `machines list` to read the names\n"},
		{"deleting the machine lists the loss and stops", []string{"machines", "delete", "dev"}, 2, "",
			"the call destroys what is named above, and nothing confirmed it: the machine dev, its disk and everything on it\n  repair: read what is lost, then run it again with --yes\n"},
		{"with the word, it is deleted", []string{"machines", "delete", "dev", "--yes"}, 0, `{"data":{"name":"dev"},"citation":null}` + "\n", ""},
	}
	for _, s := range story {
		var stdout, stderr bytes.Buffer
		run := exec.Command(binary, s.args...)
		run.Dir, run.Stdout, run.Stderr = project, &stdout, &stderr
		run.Env = apart(home, "SPWN_ENGINE_HYPERVISOR="+hypervisor, "SPWN_STORAGE_NEARLY_FULL=8", "SPWN_ACTIVITY_EVERY=0")
		if err := homeless(run.Env); err != nil {
			t.Fatalf("%s: %v", s.does, err)
		}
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
