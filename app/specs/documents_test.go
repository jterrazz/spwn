package specs_test

import (
	"encoding/json"
	"maps"
	"os"
	"slices"
	"testing"

	"spwn.sh/core/engine/specs/documenttest"
)

// invariant: every document the desktop's demo draws in place of an extension's page is one the kernel would send:
// read into its types and judged by its check, so a page the demo draws and an extension could not write is red here.
func TestTheDocumentsTheDemoStandsInWithAreSound(t *testing.T) {
	raw, err := os.ReadFile("../desktop/specs/pages/stand-ins.json")
	if err != nil {
		t.Fatal(err)
	}
	var written map[string]map[string]json.RawMessage
	if err := json.Unmarshal(raw, &written); err != nil {
		t.Fatal(err)
	}
	if len(written) == 0 {
		t.Fatal("the demo stands in with no page")
	}
	for _, name := range slices.Sorted(maps.Keys(written)) {
		for _, asked := range slices.Sorted(maps.Keys(written[name])) {
			document, err := documenttest.Document(written[name][asked])
			if err == nil {
				err = document.Sound()
			}
			if err != nil {
				t.Errorf("the page %s, asked %q: %v", name, asked, err)
			}
		}
	}
}
