package contract

import (
	"context"
	"errors"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

var (
	ErrNoUndo = errors.New("it is not undone by Machines")
	// value: an Undo that kept an edit of the owner's which still acts, so
	// off ends needing the owner, never done.
	ErrKept = errors.New("the owner's edit is kept and still acts")
)

type Keeper interface {
	// value: why a setting that reads changed since, or that could not be
	// read, which off keeps as it is, still acts: nil when keeping it is the
	// end of it.
	Kept(ctx context.Context, it catalog.Setting) error
}

type Recorder interface {
	// value: whether the applier's own record holds something it wrote of
	// the setting, which off takes back whatever the setting's row reads.
	Holds(ctx context.Context, it catalog.Setting) (bool, error)
	// value: what the applier's record holds that the settings defined
	// here today do not account for, by the setting that wrote it: the
	// files its values are still in, as their package named them.
	Left(ctx context.Context, defined []catalog.Setting) (map[string][]string, error)
	// invariant: TakeBack goes by the record alone, for a setting no
	// package describes here any more: what the file still holds exactly as
	// written is removed, the rest is said, and its entries are dropped.
	TakeBack(ctx context.Context, setting string) (settings.Change, error)
}

type Valued interface {
	// invariant: Given reads and never writes, and answers by the one
	// comparison its Apply makes of the same values: a row read against
	// them and the apply that follows never say two things.
	Given(ctx context.Context, it catalog.Setting, values map[string]string) (settings.Given, error)
}

type Applier interface {
	// value: the kind of effect it writes, its key in Appliers.
	Kind() catalog.EffectKind
	// invariant: Observe reads and never writes; a setting it cannot read
	// back reads Blind. Its fingerprint is what the machine holds of the
	// setting's effect: an edit by hand, or a part of it taken away, moves
	// it; a part station has yet to write (a file, a block, a workspace,
	// a hook the setting gained) does not, so a setting still as station
	// last left it reads as station's to write again, never as the
	// owner's change.
	Observe(ctx context.Context, it catalog.Setting) (settings.Observation, error)
	// invariant: once Apply returns no error, Observe reads it present and
	// exactly as station writes it, or the change reads Left: a whole file
	// that is there, neither what the setting writes nor Machines' own (as
	// last recorded, or an earlier form of it), is replaced only by a
	// Write that carries Replace; any other leaves it, writes nothing of
	// the setting, and says so.
	Apply(ctx context.Context, it catalog.Setting, values map[string]string, by settings.Write) (settings.Change, error)
	// invariant: Undo removes only what station wrote; once it returns no
	// error, Observe reads it absent. ErrNoUndo changes nothing; ErrKept
	// keeps the owner's edit.
	Undo(ctx context.Context, it catalog.Setting) (settings.Change, error)
}

// invariant: the slot settings.effect: an Applier fills it under its key,
// the composition lists the ones compiled in, and the family finds one by
// that key alone.

type Appliers map[catalog.EffectKind]Applier

func NewAppliers(all ...Applier) Appliers {
	out := Appliers{}
	for _, a := range all {
		out[a.Kind()] = a
	}
	return out
}

func (a Appliers) For(it catalog.Setting) (Applier, bool) {
	if it.Effect == nil {
		return nil, false
	}
	applier, ok := a[it.Effect.Kind()]
	return applier, ok
}
