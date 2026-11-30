package main

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
)

func TestMain(m *testing.M) {
	if len(os.Args) == 3 && os.Args[1] == "hold" {
		if err := holdUntilClosed(os.Args[2], os.Stdin); err != nil {
			os.Exit(1)
		}
		return
	}
	os.Exit(m.Run())
}

// value: a `tart` that says what it was run with: its words, its home, its TART_HOME and the machines laid in it, and
// a list of one machine whose members are out of order and whose moment is a real one.
const stub = `#!/bin/sh
if [ "$1" = list ]; then
  printf '[\n  {\n    "Name" : "zeta",\n    "Accessed" : "2026-11-30T01:02:03Z"\n  }\n]\n'
  exit 0
fi
echo "$* home=$HOME tart=$TART_HOME vms=$(ls "$TART_HOME/vms")" >&2
exit 2
`

func TestACaseIsRecordedFromWhatTartPrintedInItsOwnFolder(t *testing.T) {
	bin, cases, workdir := t.TempDir(), t.TempDir(), t.TempDir()
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	typed := "description: what tart says\nfixture: ./__fixtures__/one/\nenv:\n    - HOME=$WORKDIR\n    - TART_HOME=$WORKDIR/.tart\nruns:\n    - command: ip zeta\n      exit: 0\n    - command: list --format json\n      exit: 1\n      stderr: |\n          typed by hand\n"
	files := map[string]string{
		filepath.Join(bin, "tart"):           stub,
		filepath.Join(cases, "ip.spec.yaml"): typed,
		filepath.Join(cases, "__fixtures__", "one", ".tart", "vms", "zeta", "config.json"): "{}\n",
	}
	for name, content := range files {
		if err := os.MkdirAll(filepath.Dir(name), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(name, []byte(content), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := record(filepath.Join(cases, "ip.spec.yaml"), workdir); err != nil {
		t.Fatal(err)
	}
	raw, _ := os.ReadFile(filepath.Join(cases, "ip.spec.yaml"))
	want := "description: what tart says\nfixture: ./__fixtures__/one/\nenv:\n    - HOME=$WORKDIR\n    - TART_HOME=$WORKDIR/.tart\nruns:\n    - command: ip zeta\n      exit: 2\n      stderr: |\n          ip zeta home=" + workdir + " tart=" + workdir + "/.tart vms=zeta\n    - command: list --format json\n      exit: 0\n      stdout: |\n          [\n            {\n              \"Accessed\" : \"{{iso8601}}\",\n              \"Name\" : \"zeta\"\n            }\n          ]\n"
	if string(raw) != want {
		t.Errorf("recorded:\n%s\nwant:\n%s", raw, want)
	}
}

func TestAHeldMachineIsLockedByAProcessOfItsOwn(t *testing.T) {
	workdir := t.TempDir()
	config := filepath.Join(workdir, ".tart", "vms", "zeta", "config.json")
	if err := os.MkdirAll(filepath.Dir(config), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(config, []byte("{}\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	holders, err := serve([]map[string]map[string]string{{"held": {"MACHINE": "zeta"}}}, workdir)
	if err != nil {
		release(holders)
		t.Fatal(err)
	}
	file, err := os.Open(config)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	probe := syscall.Flock_t{Type: syscall.F_RDLCK}
	if err := syscall.FcntlFlock(file.Fd(), syscall.F_GETLK, &probe); err != nil || probe.Type != syscall.F_WRLCK || int(probe.Pid) != holders[0].Process.Pid {
		t.Errorf("the lock of zeta: %+v %v, want a write lock held by %d", probe, err, holders[0].Process.Pid)
	}
	release(holders)
	probe = syscall.Flock_t{Type: syscall.F_RDLCK}
	if err := syscall.FcntlFlock(file.Fd(), syscall.F_GETLK, &probe); err != nil || probe.Type != syscall.F_UNLCK {
		t.Errorf("the lock of zeta once released: %+v %v, want none", probe, err)
	}
	if _, err := serve([]map[string]map[string]string{{"booted": {"MACHINE": "zeta"}}}, workdir); err == nil {
		t.Error("serve of booted: no error, want the recorder to start `held` alone")
	}
}

func TestARecordIsRefusedUnlessTartHomeIsAFreshThrowawayFolder(t *testing.T) {
	home, temp := t.TempDir(), t.TempDir()
	fresh := filepath.Join(temp, "fresh")
	used := filepath.Join(temp, "used")
	for _, folder := range []string{fresh, used, filepath.Join(home, ".tart")} {
		if err := os.MkdirAll(folder, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(used, "left"), nil, 0o644); err != nil {
		t.Fatal(err)
	}
	refused := map[string]string{
		"":                                 "TART_HOME is unset",
		filepath.Join(home, ".tart"):       "TART_HOME is the real ~/.tart",
		filepath.Join(home, ".tart") + "/": "TART_HOME is the real ~/.tart",
		home + "/x/../.tart":               "TART_HOME is the real ~/.tart",
		"fresh/.tart":                      "TART_HOME is not an absolute path",
		filepath.Join(fresh, "machines"):   "TART_HOME is not named .tart",
		home + "/elsewhere/.tart":          "TART_HOME is not under the temporary folder",
		filepath.Join(used, ".tart"):       "TART_HOME is not in an empty folder",
	}
	for tartHome, want := range refused {
		if _, err := throwaway(tartHome, home, temp); err == nil || !strings.HasPrefix(err.Error(), want) {
			t.Errorf("TART_HOME=%q: refused with %v, want %q", tartHome, err, want)
		}
	}
	workdir, err := throwaway(filepath.Join(fresh, ".tart"), home, temp)
	if resolved, _ := filepath.EvalSymlinks(fresh); err != nil || workdir != resolved {
		t.Errorf("a fresh throwaway TART_HOME: %q, %v, want %q", workdir, err, resolved)
	}
}
