package calls

import (
	"context"
	"slices"
	"sync"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingscontract "github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

type ListIn struct {
	// value: the values a Machinefile gives a setting, by its name: its
	// row is read against them, Applied only while the machine holds them.
	Values map[string]map[string]string `json:",omitempty"`
}

// invariant: a row read against the values given answers by the
// comparison the setting's own apply makes of them (contract.Valued); a
// setting that makes none, or whose read fails, keeps its row.
func given(ctx context.Context, d Deps, it catalog.Setting, row settings.Row, values map[string]string) settings.Row {
	a, ok := d.Appliers.For(it)
	if !ok || values == nil {
		return row
	}
	valued, ok := a.(settingscontract.Valued)
	if !ok {
		return row
	}
	g, err := valued.Given(ctx, it, values)
	if err != nil {
		return row
	}
	return settings.JudgeGiven(row, g)
}

var List = call.Watch[Deps, ListIn, []settings.Row]{
	Name: "settings.list", Section: section.Settings, Where: call.AtTarget, Applies: settings.Applies,
	Run: func(ctx context.Context, d Deps, in ListIn, _ call.Progress) (<-chan call.Update[[]settings.Row], error) {
		// invariant: the first value is every setting, those that live here
		// being read; each fills as its Applier answers, so the list costs its
		// slowest read.
		pkgs := d.Settings.Packages()
		off := offThisMac(d)
		type answer struct {
			i   int
			row settings.Row
		}
		// invariant: the record is the source of what Machines owes: what
		// it holds that a setting as defined today does not account for
		// (leftOf) is on that setting's row, and a setting the catalogue has
		// no longer has a row of its own.
		held := leftOf(ctx, d)
		gone := unlisted(d, held)
		rows := make([]settings.Row, len(pkgs), len(pkgs)+len(catalog.CheckedSettings)+len(gone))
		answers := make(chan answer, len(pkgs)+len(catalog.CheckedSettings))
		left := 0
		for i, it := range pkgs {
			if !d.Settings.Lives(it) || off[it.Name] {
				row, _ := judge(ctx, d, it, off)
				rows[i] = withLeft(row, held)
				continue
			}
			rows[i] = settings.Row{Name: it.Name, Package: it, Group: settings.GroupOf(it), State: settings.StateReading, Origin: originOf(d, it.Name)}
			left++
			go func() {
				row, _ := judge(ctx, d, it, off)
				answers <- answer{i, withLeft(given(ctx, d, it, row, in.Values[it.Name]), held)}
			}()
		}
		expect := sync.OnceValue(func() settings.Expectation { return expectation(ctx, d, off) })
		for _, it := range catalog.CheckedSettings {
			i := len(rows)
			rows = append(rows, settings.Row{Name: it.Name, Group: settings.Checked, State: settings.StateReading, Origin: originOf(d, it.Name)})
			left++
			go func() { answers <- answer{i, judgeChecked(ctx, d, it, off, expect())} }()
		}
		rows = append(rows, gone...)
		out := make(chan []settings.Row)
		go func() {
			defer close(out)
			send := func() bool {
				select {
				case out <- slices.Clone(rows):
					return true
				case <-ctx.Done():
					return false
				}
			}
			if !send() {
				return
			}
			for ; left > 0; left-- {
				a := <-answers
				rows[a.i] = a.row
				if !send() {
					return
				}
			}
		}()
		return call.Updates(ctx, out), nil
	},
}
