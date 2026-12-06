package specs_test

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// value: the identifier of an app bundle as a sentence writes one, between backticks.
var identifier = regexp.MustCompile("`((?:com|sh)(\\.[a-z0-9-]+){2,})`")

// value: the identifier the table of channels hands next's bundle, read in the TypeScript of the repository the
// oracle stands in, which owns the table and shares it with no path of the oracle.
var nextOfTable = regexp.MustCompile(`next: \{[^}]*\bid: '([^']+)'`)

// value: the table of channels, from the root of the oracle.
var table = filepath.Join(root, "..", "..", "core", "kernel", "configuration", "channels.ts")

// invariant: the case owed in `specs/acceptance` names Spwn Next by the identifier its channel's build hands its
// bundle, read from the table of channels, and every identifier of Spwn it writes is that one: a name typed by hand
// is red (`specs/port/divergences.md`, "The oracle's own rules", plan amendment 186).
func TestThePendingCaseNamesSpwnNextByItsBundle(t *testing.T) {
	data, err := os.ReadFile(table)
	if err != nil {
		t.Fatal(err)
	}
	declared := nextOfTable.FindStringSubmatch(string(data))
	if declared == nil || declared[1] == "" {
		t.Fatalf("the table of channels hands next's bundle no identifier")
	}
	bundle := declared[1]
	page, err := os.ReadFile(filepath.Join(root, "specs/acceptance/README.md"))
	if err != nil {
		t.Fatal(err)
	}
	named := false
	for _, found := range identifier.FindAllStringSubmatch(string(page), -1) {
		switch {
		case found[1] == bundle:
			named = true
		case strings.Contains(found[1], "spwn"):
			t.Errorf("the pending case names Spwn Next %s, and its bundle declares %s", found[1], bundle)
		}
	}
	if !named {
		t.Errorf("the pending case never names Spwn Next by %s", bundle)
	}
}
