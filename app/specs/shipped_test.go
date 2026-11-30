package specs_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// value: the check the desktop's builds run on the engine before they bundle it.
const unproved = root + "/app/desktop/specs/bench/unproved.sh"

// value: the engine built as a shipped build builds it, with the GOFLAGS of the host it is built on.
func shipped(t *testing.T, goflags string) string {
	t.Helper()
	binary := filepath.Join(t.TempDir(), "spwn")
	command := exec.Command("go", "build", "-o", binary, "./app/cli")
	command.Dir, command.Env = root, append(os.Environ(), "GOWORK=off", "GOFLAGS="+goflags)
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("the program does not build: %v\n%s", err, out)
	}
	return binary
}

// invariant: an engine is bundled only when no seam of a proof reached its build: one built as the proofs build it,
// or by a host whose GOFLAGS set `-X spwn.sh/app.ssh`, is refused in one sentence; one built plainly passes.
func TestAShippedEngineCarriesNoSeamOfAProof(t *testing.T) {
	for _, c := range []struct {
		name    string
		binary  func(t *testing.T) string
		refused bool
	}{
		{"built as the proofs build it", func(t *testing.T) string { return build(t, root) }, true},
		{"built under a host's GOFLAGS", func(t *testing.T) string { return shipped(t, "-ldflags=-X=spwn.sh/app.ssh=home") }, true},
		{"built plainly", func(t *testing.T) string { return shipped(t, "") }, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			binary := c.binary(t)
			out, err := exec.Command("sh", unproved, binary).CombinedOutput()
			said := "refused: " + binary + " was built with a seam of a proof, -X spwn.sh/app., which no shipped engine carries\n"
			switch {
			case c.refused && (err == nil || string(out) != said):
				t.Errorf("got %v, %q; want it refused, saying %q", err, out, said)
			case !c.refused && (err != nil || strings.TrimSpace(string(out)) != ""):
				t.Errorf("got %v, %q; want it passed in silence", err, out)
			}
		})
	}
}
