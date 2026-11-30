package skeleton_test

import (
	"encoding/json"
	"maps"
	"os"
	"path"
	"slices"
	"testing"

	"spwn.sh/app"
	"spwn.sh/specs/architecture/skeleton"
)

// value: the plugging table of the desktop: for each method of its gateway, the document it answers and the call of
// the program that will; for each page of the demo, by a pattern of its name, the call that will answer its read, or
// the gap no call fills yet; and each call a button of the demo makes that the program does not name, with why.
type plugging struct {
	Methods []struct {
		Method   string `json:"method"`
		Document string `json:"document"`
		Call     string `json:"call"`
	} `json:"methods"`
	Pages []struct {
		Pages string `json:"pages"`
		Call  string `json:"call"`
		Gap   string `json:"gap"`
	} `json:"pages"`
	Calls map[string]string `json:"calls"`
}

func read[T any](t *testing.T, file string) T {
	t.Helper()
	raw, err := os.ReadFile(root + "/" + file)
	if err != nil {
		t.Fatal(err)
	}
	var held T
	if err := json.Unmarshal(raw, &held); err != nil {
		t.Fatal(err)
	}
	return held
}

// value: every document the demo answers, by the name of its page and what it was asked; null for a page it writes
// none for.
func demoted(t *testing.T) map[string]map[string]any {
	t.Helper()
	written := read[map[string]map[string]any](t, "app/desktop/specs/pages/demo.json")
	if len(written) == 0 {
		t.Fatal("the demo answers no page")
	}
	return written
}

// value: the calls of the program: `answered` when a handler answers it; `owed` when a part declares it and no call
// answers it yet, or the accepted command line names it.
func known(t *testing.T) map[string]string {
	t.Helper()
	tree, err := skeleton.Load(os.DirFS(root))
	if err != nil {
		t.Fatal(err)
	}
	composed, err := app.Compose(nil, nil, "", "", nil)
	if err != nil {
		t.Fatal(err)
	}
	calls := map[string]string{}
	for _, name := range tree.Commanded() {
		calls[name] = "owed"
	}
	for _, part := range composed.Parts {
		for _, command := range part.Commands {
			if command.Owed {
				calls[command.Call] = "owed"
			}
		}
		if part.Outline != nil {
			for _, name := range part.Outline.Calls {
				calls[name] = "owed"
			}
		}
	}
	for _, handler := range composed.Calls {
		calls[handler.Meta().Name] = "answered"
	}
	return calls
}

// value: every call a document names for a button to make.
func pressed(value any, into map[string]bool) {
	switch held := value.(type) {
	case []any:
		for _, item := range held {
			pressed(item, into)
		}
	case map[string]any:
		if name, ok := held["call"].(string); ok && held["kind"] == "call" {
			into[name] = true
		}
		for _, item := range held {
			pressed(item, into)
		}
	}
}

func table(t *testing.T) plugging {
	t.Helper()
	return read[plugging](t, "app/desktop/specs/pages/plugging.json")
}

// invariant: each method of the desktop's gateway is answered by a call the program answers, the act excepted, which
// makes the call its button names.
func TestEachMethodOfTheDesktopsGatewayIsACallOfTheProgram(t *testing.T) {
	calls := known(t)
	for _, row := range table(t).Methods {
		switch {
		case row.Method == "act" && row.Call == "":
		case calls[row.Call] != "answered":
			t.Errorf("the method %s says the call %q, which the program does not answer", row.Method, row.Call)
		}
	}
}

// invariant: each page the demo writes a document for is plugged by exactly one row of the table: a call of the
// program, answered or owed, or a gap said in words. A row that plugs no page, or names a call nothing declares, is red.
func TestEachPageOfTheDemoIsPluggedOrAGap(t *testing.T) {
	calls, plugged, written := known(t), table(t), demoted(t)
	used := make([]bool, len(plugged.Pages))
	for _, page := range slices.Sorted(maps.Keys(written)) {
		if written[page] == nil {
			continue
		}
		var rows []int
		for i, row := range plugged.Pages {
			if matched, _ := path.Match(row.Pages, page); matched {
				rows = append(rows, i)
				used[i] = true
			}
		}
		if len(rows) != 1 {
			t.Errorf("the page %s is plugged by %d rows of the table, where one is due", page, len(rows))
		}
	}
	for i, row := range plugged.Pages {
		switch {
		case !used[i]:
			t.Errorf("the row %s plugs no page of the demo", row.Pages)
		case (row.Call == "") == (row.Gap == ""):
			t.Errorf("the row %s must name a call or say a gap, and not both", row.Pages)
		case row.Call != "" && calls[row.Call] == "":
			t.Errorf("the row %s names the call %q, which the program does not name", row.Pages, row.Call)
		}
	}
}

// invariant: each call a button of the demo makes is named by the program, answered or owed, or listed in the table
// with why it is not; a call listed there that the program names, or that no button makes, is red.
func TestEachCallTheDemoMakesIsNamedOrListed(t *testing.T) {
	calls, plugged := known(t), table(t)
	made := map[string]bool{}
	for _, given := range demoted(t) {
		pressed(given, made)
	}
	for _, name := range slices.Sorted(maps.Keys(made)) {
		if calls[name] == "" && plugged.Calls[name] == "" {
			t.Errorf("a button of the demo makes %s, which the program does not name and the table does not list", name)
		}
	}
	for _, name := range slices.Sorted(maps.Keys(plugged.Calls)) {
		switch {
		case !made[name]:
			t.Errorf("the table lists %s, which no button of the demo makes", name)
		case calls[name] != "":
			t.Errorf("the table lists %s, which the program names: %s", name, calls[name])
		}
	}
}
