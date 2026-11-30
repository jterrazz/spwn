package replaced

import (
	"os"
	"path/filepath"
	"testing"
)

const station = `#!/bin/sh
here="$(dirname "$0")"
[ "$*" = "machines --this-mac --json" ] || { echo "unknown line: $*" >&2; exit 2; }
printf '{"macs":[{"name":"this","this_mac":true,"vms":['
separator=''
for machine in "$here"/machines/*; do
	[ -e "$machine" ] || continue
	printf '%s{"name":"%s","state":"%s"}' "$separator" "$(basename "$machine")" "$(cat "$machine")"
	separator=','
done
printf ']}]}\n'
`

const ssh = `#!/bin/sh
here="$(dirname "$0")"
[ "$1 $3 $5 $7" = "-o -o -o -o" ] && [ "${10}" = "--" ] || { echo "usage: ssh" >&2; exit 255; }
shift 8
name="$1"
shift 2
[ -e "$here/machines/$name" ] || { echo "ssh: Could not resolve hostname $name" >&2; exit 255; }
[ "$(cat "$here/machines/$name")" = running ] || { echo "ssh: connect to host $name port 22: Connection refused" >&2; exit 255; }
PATH="$here/inside:$PATH" exec sh -c "$*"
`

// value: the two programs of the released Spwn as real programs, for the proofs that run the built binary: a folder
// holding its command line, `station`, which lists the machines of this Mac, and `ssh`, which logs into a running one
// and runs the line it is handed with a shell, as a machine does; one file per machine with its state, and the
// programs found inside every machine, each a shell script. It answers the folder, to put first on the PATH.
func Programs(t *testing.T, machines, inside map[string]string) string {
	t.Helper()
	folder := t.TempDir()
	files := map[string]string{"station": station, "ssh": ssh}
	for name, state := range machines {
		files["machines/"+name] = state
	}
	for program, script := range inside {
		files["inside/"+program] = "#!/bin/sh\n" + script
	}
	for _, sub := range []string{"machines", "inside"} {
		if err := os.Mkdir(filepath.Join(folder, sub), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(folder, name), []byte(content), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	return folder
}
