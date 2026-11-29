package mind

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"testing"

	"spwn.sh/packages/platform"
)

func names(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	out := make([]string, 0, len(entries))
	for _, e := range entries {
		out = append(out, e.Name())
	}
	return out
}

func TestTwoImportsOfOneNameAtOnceLeaveOneWholeAgentAndTheLoserRemovesNothing(t *testing.T) {
	agents, _ := importProject(t)
	archives := []string{
		writeArchive(t, []entry{reg("SOUL.md", "x\n"), reg("x.md", "x\n")}),
		writeArchive(t, []entry{reg("SOUL.md", "y\n"), reg("y.md", "y\n")}),
	}
	wholes := [][]string{{"SOUL.md", "x.md"}, {"SOUL.md", "y.md"}}
	for round := range 60 {
		name := fmt.Sprintf("neo%d", round)
		start := make(chan struct{})
		failed := make([]error, len(archives))
		var both sync.WaitGroup
		for i, archive := range archives {
			both.Go(func() {
				<-start
				failed[i] = Import(name, archive)
			})
		}
		close(start)
		both.Wait()

		won := slices.Index(failed, nil)
		if won < 0 || !errors.Is(failed[1-won], ErrExists) {
			t.Fatalf("round %d: the two imports ended %v and %v; want one landed and the other refused as already there", round, failed[0], failed[1])
		}
		if got := names(t, filepath.Join(agents, name)); !slices.Equal(got, wholes[won]) {
			t.Fatalf("round %d: the agent holds %v; want the winner's archive whole, %v", round, got, wholes[won])
		}
		soul, err := os.ReadFile(filepath.Join(agents, name, "SOUL.md"))
		if want := []string{"x\n", "y\n"}[won]; err != nil || string(soul) != want {
			t.Fatalf("round %d: SOUL.md = %q, %v; want the winner's %q", round, soul, err, want)
		}
	}
	if got := names(t, agents); len(got) != 60 {
		t.Errorf("the agents folder holds %d entries, want the 60 agents and nothing an import left: %v", len(got), got)
	}
}

func TestAnImportKilledBeforeItLandsLeavesNoAgentAndItsNameFree(t *testing.T) {
	agents, _ := importProject(t)
	archive := writeArchive(t, []entry{reg("SOUL.md", "soul\n"), reg("playbooks/review.md", "review\n")})
	entries, err := importEntries(archive, importBounds{entry: maxImportEntry, total: maxImportTotal})
	if err != nil {
		t.Fatal(err)
	}
	files := platform.DataFiles()
	if _, err = stage(files, filepath.Join(agents, "neo"), entries); err != nil {
		t.Fatal(err)
	}
	if err = files.Close(); err != nil {
		t.Fatal(err)
	}

	listed, err := List()
	if err != nil || len(listed) != 0 {
		t.Errorf("List = %+v, %v; want no agent while none has landed", listed, err)
	}
	if _, err = os.Lstat(filepath.Join(agents, "neo")); !os.IsNotExist(err) {
		t.Errorf("the agent's folder is there before its import landed: %v", err)
	}
	if err = Import("neo", archive); err != nil {
		t.Fatalf("the next import of the name = %v; want it free", err)
	}
	if listed, err = List(); err != nil || len(listed) != 1 || listed[0].Name != "neo" || listed[0].Refused != "" {
		t.Errorf("List = %+v, %v; want neo alone", listed, err)
	}
}
