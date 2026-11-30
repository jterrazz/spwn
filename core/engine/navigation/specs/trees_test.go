package specs_test

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"os"
	"testing"

	"spwn.sh/core/engine/navigation"
)

var update = flag.Bool("update", false, "rewrite the golden of the Machine tree from what the brick builds")

// invariant: the golden of the Machine tree is what the brick builds of it for two machines, one of which needs its
// owner: a hand edit of the file, or a change of what the brick writes that the file does not follow, is red.
// `-update` rewrites it, and the rewrite is the commit that says so. The file is read compact, so the formatter of
// the repository may lay it out as it likes.
func TestTheMachineTreeIsTheGolden(t *testing.T) {
	given := navigation.Given{Machines: two, Needs: func(_ context.Context, machine string) int {
		if machine == "lab" {
			return 2
		}
		return 0
	}}
	answer, err := asked(t, navigation.Compose(given), "navigation.read", "")
	if err != nil {
		t.Fatal(err)
	}
	var read struct {
		Machine json.RawMessage `json:"machine"`
	}
	if err := json.Unmarshal([]byte(answer), &read); err != nil {
		t.Fatal(err)
	}
	var indented bytes.Buffer
	if err := json.Indent(&indented, read.Machine, "", "    "); err != nil {
		t.Fatal(err)
	}
	if *update {
		if err := os.WriteFile("trees/machine.json", append(indented.Bytes(), '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	golden, err := os.ReadFile("trees/machine.json")
	if err != nil {
		t.Fatal(err)
	}
	var kept, built bytes.Buffer
	if err := json.Compact(&kept, golden); err != nil {
		t.Fatal(err)
	}
	if err := json.Compact(&built, read.Machine); err != nil {
		t.Fatal(err)
	}
	if kept.String() != built.String() {
		t.Errorf("the Machine tree is\n%s\nthe golden holds\n%s", built.String(), kept.String())
	}
}
