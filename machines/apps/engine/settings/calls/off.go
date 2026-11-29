package calls

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/confirm"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/core/section"
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

type OffIn struct {
	Names   []string
	Confirm string
}

var Off = call.Call[Deps, OffIn, []settings.Change]{
	Name: "settings.off", Section: section.Settings, Where: call.AtTarget, Applies: settings.Applies, Confirm: confirm.OffHere,
	Errors: []fail.Code{Unknown, NotForThisMachine, NeedsAdmin, confirm.YesNeeded},
	Run: func(ctx context.Context, d Deps, in OffIn, _ call.Progress) (answer []settings.Change, err error) {
		defer func() { answer = settings.Answered(answer) }()
		// invariant: off never destroys a change of the owner's: only a
		// setting still exactly as station applied it is undone, or one whose
		// only drift is in what holds it (Loose), or one an applier's record
		// holds, by that record alone; any other is left as it is,
		// and every one is Off here after. A checked
		// setting Off here is only no longer checked here.
		var pkgs []catalog.Setting
		var checked, gone []string
		held := leftOf(ctx, d)
		for _, name := range in.Names {
			if c, ok := settings.CheckedNamed(name); ok {
				if !d.Settings.Lives(catalog.Setting{Name: c.Name, Kinds: c.Kinds}) {
					return nil, fail.New(fail.NotForThisMachine, NotForThisMachine, name, map[string]string{"why": settings.LivesOnReason(c.Kinds)})
				}
				checked = append(checked, name)
				continue
			}
			it, err := find(d, name, true)
			if err != nil {
				// invariant: a name the catalogue no longer reaches here is
				// still off's to take back while a record holds it: by that
				// record alone, since no package says what it wrote.
				if len(held[name]) > 0 {
					gone = append(gone, name)
					continue
				}
				return nil, err
			}
			if err := admitted(d, it, "off"); err != nil {
				return nil, err
			}
			pkgs = append(pkgs, it)
		}
		if err := confirm.Require(confirm.Of(confirm.OffHere, d.Kind, offFacts(ctx, d, in.Names)...), strings.Join(in.Names, ", "), in.Confirm); err != nil {
			return nil, err
		}
		off := offThisMac(d)
		changes := make([]settings.Change, 0, len(pkgs)+len(checked))
		for _, name := range checked {
			off[name] = true
			changes = append(changes, settings.Change{Package: name, Verb: "off", Result: catalog.StateOK,
				Steps: []settings.ChangeStep{{Label: "off here", State: catalog.StateOK, Detail: "not checked on this machine"}}})
		}
		for _, it := range pkgs {
			row, now := judge(ctx, d, it, map[string]bool{})
			change, done := undo(ctx, d, it, "off", row, now)
			if done {
				if err := forget(ctx, d, it); err != nil {
					return changes, err
				}
				off[it.Name] = true
			}
			changes = append(changes, change)
		}
		for _, name := range gone {
			// invariant: nothing applies it here any more, so there is no
			// Off here to record: only what it left is taken back.
			change, done := takeLeft(ctx, d, name)
			if done {
				if err := d.Applied.Delete(ctx, name); err != nil {
					return changes, err
				}
			}
			changes = append(changes, change)
		}
		return changes, setOff(d, off)
	},
}

func takeLeft(ctx context.Context, d Deps, name string) (change settings.Change, done bool) {
	change = settings.Change{Package: name, Verb: "off", Result: catalog.StateOK}
	for _, l := range recorders(d) {
		taken, err := l.TakeBack(ctx, name)
		change.Steps = append(change.Steps, taken.Steps...)
		switch {
		case errors.Is(err, contract.ErrKept):
			change.Result = catalog.StateBroken
			change.Steps = append(change.Steps, settings.ChangeStep{Label: "needs you", State: catalog.StateBroken, Detail: err.Error()})
			return change, false
		case err != nil:
			change.Result = catalog.StateBroken
			change.Steps = append(change.Steps, settings.ChangeStep{Label: "failed", State: catalog.StateBroken, Detail: err.Error()})
			return change, false
		}
	}
	return change, true
}

// value: one setting taken back as off takes it back: undone while it is
// still station's, a change of the owner's kept and said; done is false
// when it needs the owner first, and then nothing of it is forgotten.
func undo(ctx context.Context, d Deps, it catalog.Setting, verb string, row settings.Row, now settings.Observation) (settings.Change, bool) {
	// invariant: once the setting as defined today is taken back, what a
	// record still holds of it that this definition does not account for
	// (leftOf) is taken back by the record alone, so off and a removal
	// leave nothing of a setting whose package changed under it.
	change, done := undoDefined(ctx, d, it, verb, row, now)
	if !done || len(leftOf(ctx, d)[it.Name]) == 0 {
		return change, done
	}
	left, done := takeLeft(ctx, d, it.Name)
	change.Steps = append(change.Steps, left.Steps...)
	if !done {
		change.Result = left.Result
	}
	return change, done
}

func undoDefined(ctx context.Context, d Deps, it catalog.Setting, verb string, row settings.Row, now settings.Observation) (change settings.Change, done bool) {
	change = settings.Change{Package: it.Name, Verb: verb, Result: catalog.StateOK}
	// invariant: what an applier's own record holds is undone whatever the
	// row reads, a value of the owner's kept beside it included: its Undo
	// takes back only what the record names and the file still holds as
	// written, so the row never leaves Machines' values behind.
	holds, err := recorded(ctx, d, it)
	if err != nil {
		change.Result = catalog.StateBroken
		change.Steps = []settings.ChangeStep{{Label: "failed", State: catalog.StateBroken, Detail: err.Error()}}
		return change, false
	}
	if holds || row.State == settings.StateApplied || row.State == settings.StateChangedSince && now.Loose {
		if a, ok := d.Appliers.For(it); ok {
			undone, err := a.Undo(ctx, it)
			switch {
			case errors.Is(err, contract.ErrKept):
				change.Result = catalog.StateBroken
				change.Steps = append(slices.Clone(undone.Steps), settings.ChangeStep{Label: "needs you", State: catalog.StateBroken, Detail: err.Error()})
				return change, false
			case errors.Is(err, contract.ErrNoUndo):
				change.Steps = []settings.ChangeStep{{Label: it.Name, State: catalog.StateOK, Detail: "kept: " + err.Error()}}
			case err != nil:
				// invariant: what was taken back before the failure is
				// done, so it is said, then the failure.
				change.Result = catalog.StateBroken
				change.Steps = append(slices.Clone(undone.Steps), settings.ChangeStep{Label: "failed", State: catalog.StateBroken, Detail: err.Error()})
				return change, false
			default:
				change.Steps = undone.Steps
			}
		}
		return change, true
	}
	if row.State == settings.StateChangedSince || now.State == catalog.StateBroken {
		if k, ok := keeper(d, it); ok {
			if why := k.Kept(ctx, it); why != nil {
				change.Result = catalog.StateBroken
				change.Steps = []settings.ChangeStep{{Label: "needs you", State: catalog.StateBroken, Detail: why.Error()}}
				return change, false
			}
		}
	}
	if row.State == settings.StateChangedSince || now.Kept != "" {
		change.Steps = []settings.ChangeStep{{Label: cmp.Or(row.Where, it.Name), State: catalog.StateOK, Detail: "yours, kept as it is"}}
	}
	return change, true
}

// value: what station holds of a setting it no longer applies here: its
// record, and the port it declared public.
func forget(ctx context.Context, d Deps, it catalog.Setting) error {
	if err := d.Applied.Delete(ctx, it.Name); err != nil {
		return err
	}
	if it.Declares != nil && d.Public != nil {
		return d.Public.Undeclare(ctx, *it.Declares)
	}
	return nil
}

// value: the fact off is graded by: Never sleeps off on a Mac that hosts a
// server lets that server pause; a Mac whose machines do not read is taken
// to host one.
func offFacts(ctx context.Context, d Deps, names []string) []confirm.Fact {
	if d.All == nil || !slices.Contains(names, catalog.ProcNeverSleeps.Name()) {
		return nil
	}
	all, err := d.All.Machines(ctx)
	if err != nil {
		return []confirm.Fact{confirm.HostsServer}
	}
	for _, h := range all.Macs {
		if h.ThisMac && slices.ContainsFunc(h.VMs, func(vm machines.VM) bool { return vm.Lifetime == machines.AlwaysOn }) {
			return []confirm.Fact{confirm.HostsServer}
		}
	}
	return nil
}

func recorded(ctx context.Context, d Deps, it catalog.Setting) (bool, error) {
	a, ok := d.Appliers.For(it)
	if !ok {
		return false, nil
	}
	r, ok := a.(contract.Recorder)
	if !ok {
		return false, nil
	}
	return r.Holds(ctx, it)
}

func keeper(d Deps, it catalog.Setting) (contract.Keeper, bool) {
	a, ok := d.Appliers.For(it)
	if !ok {
		return nil, false
	}
	k, ok := a.(contract.Keeper)
	return k, ok
}
