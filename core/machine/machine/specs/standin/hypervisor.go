package standin

import (
	"os"
	"path/filepath"
	"testing"
)

const tart = `#!/bin/sh
here="$(dirname "$0")"
case "$1" in
list)
	printf '['
	separator=''
	for machine in "$here"/machines/*; do
		[ -e "$machine" ] || continue
		printf '%s{"Name":"%s","State":"%s"}' "$separator" "$(basename "$machine")" "$(cat "$machine")"
		separator=','
	done
	printf ']\n'
	;;
run) printf running > "$here/machines/$3" ;;
stop) printf stopped > "$here/machines/$2" ;;
delete) rm "$here/machines/$2" ;;
exec)
	shift 2
	PATH="$here/inside:$PATH" "$@"
	;;
esac
`

// value: what stands in for the program that runs the machines, in the proofs of whatever is built on this brick:
// a folder holding a `tart` that speaks the adapter's five commands, one file per machine with its state, and the
// programs found inside every machine, each a shell script. It answers the path of that `tart`.
func Hypervisor(t *testing.T, machines, inside map[string]string) string {
	t.Helper()
	folder := t.TempDir()
	files := map[string]string{"tart": tart}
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
	return filepath.Join(folder, "tart")
}
