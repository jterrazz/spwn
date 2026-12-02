package specs_test

import (
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// invariant: the memory is the engine's own, and a reset reaches nothing else. In a home seeded with the released
// tree, `memory dump` with Spwn closed answers an empty memory and adds no path, and `reset` says that Spwn is not
// open; the engine opened makes its memory at 0600 in its own folder alone; `memory dump` answers, `reset` and
// `memory reset` both reach `memory.reset`, confirmed by `--confirm reset` and never by `--yes` or another word, which
// empties what the program fills again; every seeded path is the same
// bytes with the same time of change, and every path the engine made lies in the folder of its state, but the folder
// of its machines, made empty in the folder of its data. Each reset is an act the journal keeps, and no reset reaches
// the journal. Once the engine is closed, `memory dump` reads the two lines and moves nothing in the home: no path
// changed, and no new one, not even a companion of the database.
func TestTheMemoryIsTheEnginesAlone(t *testing.T) {
	binary := build(t, root)
	home := homed(t)
	seeded(t, home)
	adds := defaults(home)
	state := filepath.Join(home, ".local/state/spwn-next")
	p := place{home: home, state: state, socket: filepath.Join(state, "engine.sock"), lock: filepath.Join(state, "engine.lock")}
	before := inventory(t, home)

	exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, []string{"memory", "dump", "--json"}, adds...)
	if exit != 0 || !strings.Contains(stdout, `"rows":[]`) || stderr != "" {
		t.Fatalf("memory dump with Spwn closed and no memory:\n exit %d, want 0\n stdout %q\n stderr %q", exit, stdout, stderr)
	}
	unchanged(t, before, inventory(t, home))
	if exit, _, stderr := told(t, binary, t.TempDir(), home, nil, []string{"reset", "--confirm", "reset"}, adds...); exit != 3 || stderr != "Spwn is not open. Open it: spwn-next open\n" {
		t.Fatalf("reset with Spwn closed: exit %d, want 3\n%s", exit, stderr)
	}
	unchanged(t, before, inventory(t, home))

	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	if !soon(10*time.Second, p.answers) {
		exit, stderr := closed()
		t.Fatalf("the engine never answered beside the released tree: exit %d\n%s", exit, stderr)
	}
	memory, err := os.Lstat(filepath.Join(state, "memory.db"))
	if err != nil || !memory.Mode().IsRegular() || memory.Mode().Perm() != 0o600 {
		t.Fatalf("the memory is not a file of the engine's own at 0600: %v, %v", memory, err)
	}
	for _, asked := range [][]string{{"reset", "--yes"}, {"memory", "reset", "--confirm", "memory"}} {
		if exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, asked, adds...); exit != 2 {
			t.Fatalf("spwn-next %s, which is no word for a reset: exit %d, want 2\n%s%s", strings.Join(asked, " "), exit, stdout, stderr)
		}
	}
	for _, asked := range [][]string{{"memory", "dump"}, {"reset", "--confirm", "reset"}, {"memory", "reset", "--confirm", "reset"}, {"memory", "dump"}} {
		if exit, stdout, stderr := told(t, binary, t.TempDir(), home, nil, asked, adds...); exit != 0 {
			t.Fatalf("spwn-next %s: exit %d\n%s%s", strings.Join(asked, " "), exit, stdout, stderr)
		}
	}
	exit, stdout, stderr = told(t, binary, t.TempDir(), home, nil, []string{"journal", "show", "--json"}, adds...)
	var shown struct {
		Data struct {
			Lines []struct{ Call, Outcome string }
		}
	}
	if err := json.Unmarshal([]byte(stdout), &shown); exit != 0 || err != nil || len(shown.Data.Lines) != 2 || shown.Data.Lines[0].Call != "memory.reset" || shown.Data.Lines[1].Outcome != "done" {
		t.Fatalf("journal show after `reset` and `memory reset`, each an act:\n exit %d\n stdout %q\n stderr %q", exit, stdout, stderr)
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}

	engined := inventory(t, home)
	for name, was := range before {
		if now, kept := engined[name]; !kept || !same(was, now) {
			t.Errorf("%s: removed or changed beside the memory", name)
		}
	}
	for name := range engined {
		if _, seeded := before[name]; !seeded && name != ".local/state/spwn-next" && !strings.HasPrefix(name, ".local/state/spwn-next/") &&
			name != ".local/share/spwn-next" && name != ".local/share/spwn-next/vms" {
			t.Errorf("%s: written outside the folder of the engine's state and the empty folder of its machines", name)
		}
	}

	exit, stdout, stderr = told(t, binary, t.TempDir(), home, nil, []string{"memory", "dump", "--json"}, adds...)
	var dump struct {
		Data struct {
			Rows []struct{ Store, Document string }
		}
	}
	if err := json.Unmarshal([]byte(stdout), &dump); exit != 0 || err != nil || stderr != "" || len(dump.Data.Rows) != 2 {
		t.Fatalf("memory dump with Spwn closed after the engine, the two acts kept:\n exit %d, want 0\n stdout %q\n stderr %q", exit, stdout, stderr)
	}
	for _, row := range dump.Data.Rows {
		if row.Store != "journal.lines" || !strings.Contains(row.Document, `"call":"memory.reset","outcome":"done"`) {
			t.Errorf("a row the two resets left: %+v", row)
		}
	}
	dumped := inventory(t, home)
	for name, was := range engined {
		if now, kept := dumped[name]; !kept || !same(was, now) {
			t.Errorf("%s: memory dump with Spwn closed removed or changed it", name)
		}
	}
	for name := range dumped {
		if _, there := engined[name]; !there {
			t.Errorf("%s: memory dump with Spwn closed made it", name)
		}
	}
}

// invariant: a secret handed to an act reaches no line. An act is asked with a token in its arguments, and the
// engine and the act both run with one in their environment; the act's refusal quotes the token, the journal keeps a
// line for the act, and neither `journal show` nor `memory dump` holds either token anywhere.
func TestASecretHandedToAnActReachesNoLine(t *testing.T) {
	const argued, environed = "tok3n-s3cret", "tok3n-env-s3cret"
	binary := build(t, root)
	home := homed(t)
	adds := append(defaults(home), "SPWN_PROOF_TOKEN="+environed)
	state := filepath.Join(home, ".local/state/spwn-next")
	p := place{home: home, state: state, socket: filepath.Join(state, "engine.sock"), lock: filepath.Join(state, "engine.lock")}
	closed := held(t, func(stdin io.Reader) (int, string) {
		exit, _, stderr := told(t, binary, t.TempDir(), home, stdin, engine, adds...)
		return exit, stderr
	})
	if !soon(10*time.Second, p.answers) {
		exit, stderr := closed()
		t.Fatalf("the engine never answered: exit %d\n%s", exit, stderr)
	}
	exit, _, stderr := told(t, binary, t.TempDir(), home, nil, []string{"machinefile", "apply", "--on", argued, "--yes"}, adds...)
	if exit == 0 || !strings.Contains(stderr, argued) {
		t.Fatalf("the act with a token in its arguments was not refused quoting it: exit %d\n%s", exit, stderr)
	}
	exit, shown, stderr := told(t, binary, t.TempDir(), home, nil, []string{"journal", "show", "--json"}, adds...)
	if exit != 0 || !strings.Contains(shown, `"call":"machinefile.apply"`) {
		t.Fatalf("journal show keeps no line of the act:\n exit %d\n stdout %q\n stderr %q", exit, shown, stderr)
	}
	exit, dumped, stderr := told(t, binary, t.TempDir(), home, nil, []string{"memory", "dump", "--json"}, adds...)
	if exit != 0 || !strings.Contains(dumped, "journal.lines") {
		t.Fatalf("memory dump:\n exit %d\n stdout %q\n stderr %q", exit, dumped, stderr)
	}
	for _, token := range []string{argued, environed} {
		if strings.Contains(shown, token) || strings.Contains(dumped, token) {
			t.Errorf("the token %s reached a line:\n journal %s\n memory %s", token, shown, dumped)
		}
	}
	if exit, stderr := ended(t, p.pid(t), closed); exit != 0 {
		t.Fatalf("the engine did not end at the end of its stdin: exit %d\n%s", exit, stderr)
	}
}
