package specs_test

import (
	"encoding/json"
	"testing"

	"spwn.sh/core/machine/machine/contract"
	"spwn.sh/core/machine/machine/page"
)

// invariant: the place of a machine offers the gestures of its life the command line has, each made on that machine
// and asking what its declaration asks: Start on a machine stopped, asking nothing; Stop on one that runs, asking a
// yes; Delete on any, asking its name typed again, never a yes.
func TestThePlaceOfAMachineOffersTheGesturesOfItsState(t *testing.T) {
	for state, want := range map[string]string{
		"stopped": `[{"kind":"call","asks":{"kind":"none"},"call":"machines.start","label":"Start","target":"lab","weight":"primary"},` +
			`{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.delete","label":"Delete","target":"lab","weight":"danger"}]`,
		"running": `[{"kind":"call","asks":{"kind":"yes"},"call":"machines.stop","label":"Stop","target":"lab","weight":"plain"},` +
			`{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.delete","label":"Delete","target":"lab","weight":"danger"}]`,
		"starting": `[{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.delete","label":"Delete","target":"lab","weight":"danger"}]`,
	} {
		document := page.Place(contract.Detail{Name: "lab", State: state})
		written, err := json.Marshal(document.Actions)
		if err != nil {
			t.Fatal(err)
		}
		if string(written) != want {
			t.Errorf("%s:\n%s\nwant\n%s", state, written, want)
		}
		if document.Says != "lab · "+state {
			t.Errorf("%s: it says %q", state, document.Says)
		}
	}
}
