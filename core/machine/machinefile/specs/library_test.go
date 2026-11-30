package specs_test

import (
	"context"
	"maps"
	"slices"
	"strings"
	"testing"

	systemfake "spwn.sh/core/engine/system/specs/fake"
	"spwn.sh/core/machine/machinefile"
	"spwn.sh/core/machine/machinefile/contract"
)

// invariant: a file is read where its word says: a Library name, `@<source>/<name>` or a bare name of the owner's, from
// the Library alone, and any other word, `./dev` included, as a path of the project alone. A file of the Library
// declares its keys without the Library's own words, its kind and its summary; one of another kind is refused, a name
// the Library does not hold is a file nobody gives, and so is every Library name where no Library is handed.
func TestAFileIsReadFromTheLibraryByItsNameAndFromTheProjectByItsPath(t *testing.T) {
	ctx := context.Background()
	project := systemfake.NewFiles()
	project.Lay("dev", []byte("plugins: [node]\n"), 0o644)
	project.Lay("machines/dev.yaml", []byte("plugins: [git]\n"), 0o644)
	held := map[string]string{
		"@studio/dev": "kind: machinefile\nsummary: 'A machine of the studio.'\nplugins: [mise]\n",
		"dev":         "kind: machinefile\nsummary: 'Mine.'\nplugins: [bun]\n",
		"@spwn/git":   "kind: plugin\nsummary: 'Git.'\n",
	}
	library := func(_ context.Context, name string) ([]byte, bool, error) {
		raw, found := held[name]
		return []byte(raw), found, nil
	}
	read := machinefile.Resolved(project, library)
	for word, want := range map[string]string{"@studio/dev": `["mise"]`, "dev": `["bun"]`, "machines/dev.yaml": `["git"]`, "./dev": `["node"]`} {
		declared, err := read(ctx, word)
		if err != nil || !slices.Equal(slices.Collect(maps.Keys(declared)), []string{"plugins"}) || string(declared["plugins"]) != want {
			t.Errorf("Resolved(%s) = %s, %v; want plugins %s alone", word, declared, err, want)
		}
	}
	if _, err := read(ctx, "@spwn/git"); err == nil || !strings.Contains(err.Error(), "kind: machinefile") {
		t.Errorf("a file of the Library of another kind = %v; want it refused, saying the kind a Machinefile says", err)
	}
	if _, err := read(ctx, "@studio/none"); err == nil || !strings.HasPrefix(err.Error(), string(contract.NoFile.Code)) {
		t.Errorf("a name the Library does not hold = %v; want %s", err, contract.NoFile.Code)
	}
	if _, err := machinefile.Resolved(project, nil)(ctx, "dev"); err == nil || !strings.HasPrefix(err.Error(), string(contract.NoFile.Code)) {
		t.Errorf("a Library name with no Library = %v; want %s, never the project's file", err, contract.NoFile.Code)
	}
}
