package specs_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// value: the identifier of an app bundle as a sentence writes one, between backticks.
var identifier = regexp.MustCompile("`(com(\\.[a-z0-9-]+){2,})`")

// invariant: the case owed in `specs/acceptance` names Spwn Next by the identifier its bundle declares, read from the
// bundle's own configuration, and every identifier of Spwn it writes is that one: a name typed by hand is red.
func TestThePendingCaseNamesSpwnNextByItsBundle(t *testing.T) {
	data, err := os.ReadFile(filepath.Join(root, "app/desktop/native/tauri.conf.json"))
	if err != nil {
		t.Fatal(err)
	}
	var bundle struct {
		Identifier string `json:"identifier"`
	}
	if err := json.Unmarshal(data, &bundle); err != nil || bundle.Identifier == "" {
		t.Fatalf("the bundle declares no identifier: %v", err)
	}
	page, err := os.ReadFile(filepath.Join(root, "specs/acceptance/README.md"))
	if err != nil {
		t.Fatal(err)
	}
	named := false
	for _, found := range identifier.FindAllStringSubmatch(string(page), -1) {
		switch {
		case found[1] == bundle.Identifier:
			named = true
		case strings.Contains(found[1], "spwn"):
			t.Errorf("the pending case names Spwn Next %s, and its bundle declares %s", found[1], bundle.Identifier)
		}
	}
	if !named {
		t.Errorf("the pending case never names Spwn Next by %s", bundle.Identifier)
	}
}
