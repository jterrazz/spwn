package tart_test

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/internal/infrastructure/tart"
	"spwn.sh/core/machine/machine/specs/gatewaytest"
)

// value: a stand-in that answers the five `tart` commands the adapter speaks, one file per machine beside it; what
// is run on a machine is run here.
const program = `#!/bin/sh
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
stop) printf stopped > "$machines/$2" ;;
delete) rm "$machines/$2" ;;
exec)
	shift 2
	"$@"
	;;
esac
`

// invariant: the adapter is proved against a stand-in for the `tart` program, never against a machine: what it
// asks and what it reads are the same words.
func TestTheAdapterIsAHost(t *testing.T) {
	gatewaytest.Host(t, func(t *testing.T, fleet ...domain.Machine) gateway.Host {
		folder := t.TempDir()
		if err := os.Mkdir(filepath.Join(folder, "machines"), 0o755); err != nil {
			t.Fatal(err)
		}
		for _, machine := range fleet {
			if err := os.WriteFile(filepath.Join(folder, "machines", machine.Name), []byte(machine.State), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		binary := filepath.Join(folder, "tart")
		if err := os.WriteFile(binary, []byte(program), 0o755); err != nil {
			t.Fatal(err)
		}
		return tart.Host{Binary: binary, Home: filepath.Join(folder, "vms")}
	})
}

// value: a stand-in that writes down, for every command it is asked, its verb and the home of `tart` it was handed,
// then answers as a host whose one machine runs once it is started.
const witness = `#!/bin/sh
here="$(dirname "$0")"
echo "$1 ${TART_HOME-unset} ${SPWN_PROCESS_ONLY-unset}" >> "$here/asked"
case "$1" in
list) [ -e "$here/started" ] && echo '[{"Name":"dev","State":"running"}]' || echo '[{"Name":"dev","State":"stopped"}]' ;;
run) : > "$here/started" ;;
esac
`

func witnessed(t *testing.T) (binary, asked string) {
	t.Helper()
	folder := t.TempDir()
	binary = filepath.Join(folder, "tart")
	if err := os.WriteFile(binary, []byte(witness), 0o755); err != nil {
		t.Fatal(err)
	}
	return binary, filepath.Join(folder, "asked")
}

// invariant: every command the adapter runs is handed the home of `tart` it was given, the folder of the machines of
// this engine, in the environment it was handed and no other: a home that environment holds, which may be the
// released Spwn's, is replaced, and the process's own environment, its home of `tart` among it, never reaches it.
func TestEveryCommandRunsInTheHomeItIsGiven(t *testing.T) {
	binary, asked := witnessed(t)
	own := filepath.Join(t.TempDir(), "vms")
	t.Setenv("TART_HOME", filepath.Join(t.TempDir(), "inherited"))
	t.Setenv("SPWN_PROCESS_ONLY", "leaked")
	host := tart.Host{Binary: binary, Home: own, Environment: []string{"TART_HOME=" + filepath.Join(t.TempDir(), "handed")}}
	ctx := t.Context()
	if _, err := host.Machines(ctx); err != nil {
		t.Fatal(err)
	}
	if err := host.Start(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := host.Run(ctx, "dev", []string{"true"}); err != nil {
		t.Fatal(err)
	}
	if err := host.Stop(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	if err := host.Delete(ctx, "dev"); err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(asked)
	if err != nil {
		t.Fatal(err)
	}
	verbs := map[string]bool{}
	for _, line := range strings.Split(strings.TrimSpace(string(raw)), "\n") {
		verb, rest, _ := strings.Cut(line, " ")
		home, leaked, _ := strings.Cut(rest, " ")
		verbs[verb] = true
		if home != own {
			t.Errorf("tart %s was handed the home %q, want the engine's own %q", verb, home, own)
		}
		if leaked != "unset" {
			t.Errorf("tart %s was handed the process's own environment: %q", verb, leaked)
		}
	}
	for _, verb := range []string{"list", "run", "exec", "stop", "delete"} {
		if !verbs[verb] {
			t.Errorf("tart %s was never asked, so its home is not proved", verb)
		}
	}
}

// invariant: an adapter given no home runs no `tart` at all: each command is refused before anything is run, so the
// home of the environment is never reached.
func TestNoHomeRunsNoCommand(t *testing.T) {
	binary, asked := witnessed(t)
	t.Setenv("TART_HOME", filepath.Join(t.TempDir(), "inherited"))
	host := tart.Host{Binary: binary, Environment: []string{"TART_HOME=" + filepath.Join(t.TempDir(), "handed")}}
	ctx := t.Context()
	_, listed := host.Machines(ctx)
	_, _, ran := host.Run(ctx, "dev", []string{"true"})
	for verb, err := range map[string]error{"list": listed, "start": host.Start(ctx, "dev"), "exec": ran, "stop": host.Stop(ctx, "dev"), "delete": host.Delete(ctx, "dev")} {
		if err == nil {
			t.Errorf("tart %s with no home answered, want it refused", verb)
		}
	}
	if _, err := os.Stat(asked); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("a tart was run with no home given: %v", err)
	}
}
