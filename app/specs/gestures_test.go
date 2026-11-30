package specs_test

import (
	"os"
	"regexp"
	"slices"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/page"
)

// value: the line of the process of the desktop that names the gestures of a machine's life, and each name in it.
var (
	lifeLine = regexp.MustCompile(`(?m)^pub const LIFE: \[&str; \d+\] = \[(.*)\];$`)
	quoted   = regexp.MustCompile(`"([^"]+)"`)
)

// invariant: the process lets through, by hand, exactly the gestures a machine's place offers in any state, since the
// place is no page of a part and declares no act: a gesture added to the place and not to `LIFE` would be refused
// by the process, and one in `LIFE` that no place offers would let a call through that no button makes.
func TestTheProcessLetsThroughTheGesturesOfAMachinesPlace(t *testing.T) {
	source, err := os.ReadFile(root + "/app/desktop/native/src/next.rs")
	if err != nil {
		t.Fatal(err)
	}
	line := lifeLine.FindSubmatch(source)
	if line == nil {
		t.Fatal("next.rs holds no line `pub const LIFE`")
	}
	var life []string
	for _, name := range quoted.FindAllSubmatch(line[1], -1) {
		life = append(life, string(name[1]))
	}
	var offered []string
	for _, state := range []string{"running", "stopped"} {
		for _, button := range page.Place(contract.Detail{Name: "dev", State: state}).Actions {
			if ask, ok := button.(extension.Ask); ok && !slices.Contains(offered, ask.Call) {
				offered = append(offered, ask.Call)
			}
		}
	}
	slices.Sort(life)
	slices.Sort(offered)
	if !slices.Equal(life, offered) {
		t.Errorf("LIFE lets through %q, the place of a machine offers %q", life, offered)
	}
}
