package tart_test

import (
	"os"
	"path/filepath"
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
		return tart.Host{Binary: binary}
	})
}
