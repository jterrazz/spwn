package specs_test

import (
	"encoding/json"
	"maps"
	"os"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/documenttest"
)

// value: the pages the demo draws as the approved reference draws them, which the kernel's check refuses: each with
// the refusal and why. Each waits for the kernel or the reference to give way, and a page that is no longer refused
// leaves this list.
var drawnAsTheReference = map[string]struct{ refused, why string }{
	"machine/at:linux-dev": {"the page offers 3 next steps: a page ends with two at most",
		"the reference heads a running machine with Open terminal, Stop and Delete"},
	"machine/at:macos-dev": {"the page offers 3 next steps: a page ends with two at most",
		"the reference heads a running machine with Open terminal, Stop and Delete"},
	"around/settings": {"block 3: a paragraph has no title or no words",
		"the reference closes Permissions with a paragraph under no title"},
	"machine/library": {`block 1: a line of "What it holds" has no label, or a part of no kind`,
		"the reference draws each pack of a Machinefile after the first on a line with no label"},
	"machine/library/studio/templates/agent-bench": {`block 1: a line of "What it holds" has no label, or a part of no kind`,
		"the reference draws each pack of a Machinefile after the first on a line with no label"},
	"machine/library/yours/machinefiles/web-workstation": {`block 1: a line of "What it holds" has no label, or a part of no kind`,
		"the reference draws each pack of a Machinefile after the first on a line with no label"},
}

// invariant: every document the desktop's demo answers, on every page a press reaches and under each option of its
// pickers, is one the kernel would send: read into its types and judged by its check, so a page the demo draws and no
// part of the program could write is red here. A page drawn as the reference draws it is refused as listed above, and
// by nothing else.
func TestEveryDocumentTheDemoAnswersIsSound(t *testing.T) {
	raw, err := os.ReadFile("../desktop/specs/pages/demo.json")
	if err != nil {
		t.Fatal(err)
	}
	var written map[string]map[string]json.RawMessage
	if err := json.Unmarshal(raw, &written); err != nil {
		t.Fatal(err)
	}
	if len(written) == 0 {
		t.Fatal("the demo answers no page")
	}
	for _, page := range slices.Sorted(maps.Keys(written)) {
		listed, drawn := drawnAsTheReference[page]
		for _, asked := range slices.Sorted(maps.Keys(written[page])) {
			document, err := documenttest.Document(written[page][asked])
			if err == nil {
				err = document.Sound()
			}
			switch {
			case drawn && (err == nil || err.Error() != listed.refused):
				t.Errorf("the page %s, asked %q, is listed as refused with %q, and the check says %v", page, asked, listed.refused, err)
			case !drawn && err != nil:
				t.Errorf("the page %s, asked %q: %v", page, asked, err)
			}
		}
	}
	for _, page := range slices.Sorted(maps.Keys(drawnAsTheReference)) {
		if written[page] == nil {
			t.Errorf("the page %s is listed as drawn as the reference, and the demo writes no document for it", page)
		}
	}
}
