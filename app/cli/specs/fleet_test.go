package specs_test

import (
	"slices"
	"testing"

	"spwn.sh/app/cli/presentation/presenter"
	"spwn.sh/app/cli/presentation/ui"
	machines "spwn.sh/core/machine/machine/contract"
)

// invariant: a machine shown with why no act reaches it is drawn with that reason in a column of its own, never left
// out; a fleet with no such machine is drawn as before, its name and its state.
func TestAMachineNoActReachesIsDrawnWithItsReason(t *testing.T) {
	const why = "its name is not one Spwn Next takes"
	for _, c := range []struct {
		fleet   machines.Fleet
		columns []string
		rows    [][]string
	}{
		{machines.Fleet{Machines: []machines.Machine{{Name: "dev", State: "running"}}}, []string{"name", "state"}, [][]string{{"dev", "running"}}},
		{machines.Fleet{Refused: true, Machines: []machines.Machine{{Name: "Lab", State: "stopped", Refused: why}, {Name: "dev", State: "running"}}}, []string{"name", "state", "note"}, [][]string{{"Lab", "stopped", why}, {"dev", "running", ""}}},
	} {
		view, drawn := presenter.Present("machines.list", c.fleet)
		if !drawn || len(view.Blocks) != 1 {
			t.Fatalf("machines.list of %+v drew %v, %+v", c.fleet, drawn, view)
		}
		table, is := view.Blocks[0].(ui.Table)
		if !is || !slices.Equal(table.Columns, c.columns) || len(table.Rows) != len(c.rows) {
			t.Fatalf("machines.list of %+v = %+v; want columns %q and %d rows", c.fleet, view.Blocks[0], c.columns, len(c.rows))
		}
		for i, row := range table.Rows {
			texts := make([]string, len(row))
			for j, cell := range row {
				texts[j] = cell.Text
			}
			if !slices.Equal(texts, c.rows[i]) {
				t.Errorf("row %d = %q; want %q", i, texts, c.rows[i])
			}
		}
	}
}
