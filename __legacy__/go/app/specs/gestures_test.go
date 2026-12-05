package specs_test

import (
	"encoding/json"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// value: the line of the process of the desktop that names the gestures of a machine's life, and each name in it.
var (
	lifeLine = regexp.MustCompile(`(?m)^pub const LIFE: \[&str; \d+\] = \[(.*)\];$`)
	quoted   = regexp.MustCompile(`"([^"]+)"`)
)

// invariant: the process lets through, by hand, exactly the gestures a machine's place offers in any state, since the
// place is no page of a part and declares no act: a gesture added to the place and not to `LIFE` would be refused
// by the process, and one in `LIFE` that no place offers would let a call through that no button makes. The places
// are read from the recording, which the engine answers word for word: `dev` running, `lab` stopped. The calls the
// window adds beyond those places are the lines of `life-beyond-oracle.txt` (plan amendment 147), left out of the
// comparison and nothing else.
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
	added, err := os.ReadFile(root + "/app/desktop/native/src/life-beyond-oracle.txt")
	if err != nil {
		t.Fatal(err)
	}
	beyond := strings.Fields(string(added))
	life = slices.DeleteFunc(life, func(name string) bool { return slices.Contains(beyond, name) })
	raw, err := os.ReadFile(root + "/" + recording)
	if err != nil {
		t.Fatal(err)
	}
	var recorded []struct {
		Call  string `json:"call"`
		Input struct {
			Page string `json:"page"`
		} `json:"input"`
		Told struct {
			Answer struct {
				Document struct {
					Actions []struct {
						Call string `json:"call"`
					} `json:"actions"`
				} `json:"document"`
			} `json:"answer"`
		} `json:"told"`
	}
	if err := json.Unmarshal(raw, &recorded); err != nil {
		t.Fatal(err)
	}
	var offered, places []string
	for _, asked := range recorded {
		if asked.Call != "pages.read" || !slices.Contains([]string{"machine/dev", "machine/lab"}, asked.Input.Page) {
			continue
		}
		places = append(places, asked.Input.Page)
		for _, action := range asked.Told.Answer.Document.Actions {
			if !slices.Contains(offered, action.Call) {
				offered = append(offered, action.Call)
			}
		}
	}
	if len(places) != 2 {
		t.Fatalf("the recording holds the places %q, want the place of dev and of lab", places)
	}
	slices.Sort(life)
	slices.Sort(offered)
	if !slices.Equal(life, offered) {
		t.Errorf("LIFE lets through %q, the place of a machine offers %q", life, offered)
	}
}
