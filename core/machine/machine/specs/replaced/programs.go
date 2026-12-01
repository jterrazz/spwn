package replaced

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	host "spwn.sh/core/machine/machine/internal/infrastructure/replaced"
)

// value: the label of the released engine's own job on this Mac, ENGINE-BESIDE's row 11, as the job manager lists it.
const Engine = "com.jterrazz.station.engine"

// value: the label of the one engine the released Spwn.app registers under its own bundle, row 11 too.
const Bundled = "com.jterrazz.spwn.engine"

// value: a label under the bundle of the released Spwn.app that its catalogue claims and no job of it carries yet.
const Claimed = "com.jterrazz.spwn.other"

// value: how long the engine answers a list of the released Spwn again before it runs the command line anew, which a
// proof of the built program waits out to see a list of its own.
const Fresh = host.Fresh

const station = `[ "$*" = "machines --this-mac --json" ] || { echo "unknown line: $*" >&2; exit 2; }
printf '{"macs":[{"name":"this","this_mac":true,"vms":['
separator=''
for machine in "$here"/machines/*; do
	[ -e "$machine" ] || continue
	printf '%s{"name":"%s","state":"%s"}' "$separator" "$(basename "$machine")" "$(cat "$machine")"
	separator=','
done
printf ']}]}\n'
`

const ssh = `[ "$1 $3 $5 $7" = "-o -o -o -o" ] && [ "${10}" = "--" ] || { echo "usage: ssh" >&2; exit 255; }
shift 8
name="$1"
shift 2
[ -e "$here/machines/$name" ] || { echo "ssh: Could not resolve hostname $name" >&2; exit 255; }
[ "$(cat "$here/machines/$name")" = running ] || { echo "ssh: connect to host $name port 22: Connection refused" >&2; exit 255; }
PATH="$here/inside:$PATH" exec sh -c "$*"
`

// value: the two programs of the released Spwn as real programs, for the proofs that run the built binary: its
// command line, which lists the machines of this Mac, at its place in home, `.local/bin/station`, the owner's alone,
// and `ssh` beside it, where a program built to say so runs it from, which logs into a running one and runs the line
// it is handed with a shell, as a machine does; and a folder holding one file per machine with its state, and the
// programs found inside every machine, each a shell script. It answers the folder, which holds neither program.
func Programs(t *testing.T, home string, machines, inside map[string]string) string {
	t.Helper()
	folder := t.TempDir()
	bin := filepath.Join(home, ".local", "bin")
	if err := os.MkdirAll(bin, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(bin, 0o755); err != nil {
		t.Fatal(err)
	}
	for name, script := range map[string]string{"station": station, "ssh": ssh} {
		if err := os.WriteFile(filepath.Join(bin, name), []byte("#!/bin/sh\nhere='"+folder+"'\n"+script), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	files := map[string]string{}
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

// value: the same two programs, the command line writing down every line it is asked in the file `asked` before it
// answers, and taking the time given, after it touched the file `listing`; both files lie in the folder answered.
func Witnessed(t *testing.T, home string, machines map[string]string, listing time.Duration) (folder, asked string) {
	t.Helper()
	folder = Programs(t, home, machines, nil)
	asked = filepath.Join(folder, "asked")
	inner := filepath.Join(folder, "listed")
	if err := os.WriteFile(inner, []byte("#!/bin/sh\nhere='"+folder+"'\n"+station), 0o755); err != nil {
		t.Fatal(err)
	}
	script := "#!/bin/sh\necho \"$*\" >> '" + asked + "'\n" +
		": > '" + filepath.Join(folder, "listing") + "'\nsleep " + strconv.FormatFloat(listing.Seconds(), 'f', 1, 64) + "\n" +
		"exec '" + inner + "' \"$@\"\n"
	if err := os.WriteFile(filepath.Join(home, ".local", "bin", "station"), []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	return folder, asked
}
