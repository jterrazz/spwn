package contracttest

import (
	"context"
	"errors"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

type Opened struct {
	Applier contract.Applier
	Package catalog.Setting
	// value: the owner edits what the setting wrote, by hand.
	Edit func(t *testing.T)
	// value: the values Apply is given, for a setting that asks some.
	Values map[string]string
}

func Applier(t *testing.T, open func(t *testing.T) Opened) {
	ctx := context.Background()

	t.Run("it answers to one key, by which its package selects it", func(t *testing.T) {
		o := open(t)
		key := o.Applier.Kind()
		if key == "" || o.Applier.Kind() != key || open(t).Applier.Kind() != key {
			t.Fatalf("Kind = %q, then %q; want one key, the same at every ask", key, o.Applier.Kind())
		}
		if _, ok := contract.NewAppliers(o.Applier).For(o.Package); !ok {
			t.Fatalf("the package %q does not select the Applier of key %q", o.Package.Name, key)
		}
	})

	t.Run("a setting never applied reads absent, and reading it twice changes nothing", func(t *testing.T) {
		o := open(t)
		first, err := o.Applier.Observe(ctx, o.Package)
		if err != nil {
			t.Fatalf("Observe: %v", err)
		}
		second, _ := o.Applier.Observe(ctx, o.Package)
		if first.Present() || first.Digest != second.Digest {
			t.Fatalf("Observe = %+v then %+v; want absent twice", first, second)
		}
	})

	t.Run("once applied it reads present, exactly as station writes it", func(t *testing.T) {
		o := open(t)
		if _, err := o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{}); err != nil {
			t.Fatalf("Apply: %v", err)
		}
		now, err := o.Applier.Observe(ctx, o.Package)
		if err != nil || !now.Present() || now.Diff != "" {
			t.Fatalf("Observe = %+v, %v; want present with no diff", now, err)
		}
		again, _ := o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{})
		after, _ := o.Applier.Observe(ctx, o.Package)
		if after.Digest != now.Digest {
			t.Fatalf("applying again moved the fingerprint: %s, then %s (%+v)", now.Digest, after.Digest, again)
		}
	})

	t.Run("an edit by hand moves the fingerprint", func(t *testing.T) {
		o := open(t)
		if o.Edit == nil {
			t.Skip("nothing of this setting can be edited by hand")
		}
		if _, err := o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{}); err != nil {
			t.Fatalf("Apply: %v", err)
		}
		before, _ := o.Applier.Observe(ctx, o.Package)
		o.Edit(t)
		after, _ := o.Applier.Observe(ctx, o.Package)
		if after.Digest == before.Digest {
			t.Fatalf("an edit kept the fingerprint %s", after.Digest)
		}
	})

	t.Run("undone, it reads absent again", func(t *testing.T) {
		o := open(t)
		if _, err := o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{}); err != nil {
			t.Fatalf("Apply: %v", err)
		}
		if _, err := o.Applier.Undo(ctx, o.Package); err != nil {
			if errors.Is(err, contract.ErrNoUndo) {
				return
			}
			t.Fatalf("Undo: %v", err)
		}
		if now, _ := o.Applier.Observe(ctx, o.Package); now.Present() {
			t.Fatalf("Observe = %+v after Undo; want absent", now)
		}
	})

	t.Run("a record holds nothing before Apply, nor once Undo is done", func(t *testing.T) {
		o := open(t)
		r, ok := o.Applier.(contract.Recorder)
		if !ok {
			t.Skip("it keeps no record of its own")
		}
		if held, err := r.Holds(ctx, o.Package); err != nil || held {
			t.Fatalf("Holds = %v, %v before Apply; want false", held, err)
		}
		if _, err := o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{}); err != nil {
			t.Fatalf("Apply: %v", err)
		}
		if _, err := o.Applier.Undo(ctx, o.Package); err != nil {
			t.Fatalf("Undo: %v", err)
		}
		if held, err := r.Holds(ctx, o.Package); err != nil || held {
			t.Fatalf("Holds = %v, %v once undone; want false", held, err)
		}
	})

	t.Run("the values given are held only once applied, and what Given says is left Apply leaves in the same words", func(t *testing.T) {
		o := open(t)
		v, ok := o.Applier.(contract.Valued)
		if !ok {
			t.Skip("it compares no values given")
		}
		before, _ := o.Applier.Observe(ctx, o.Package)
		g, err := v.Given(ctx, o.Package, o.Values)
		after, _ := o.Applier.Observe(ctx, o.Package)
		if err != nil || g.Held || after.Digest != before.Digest {
			t.Fatalf("before Apply, Given = %+v, %v, the fingerprint %s then %s; want not held, and nothing written", g, err, before.Digest, after.Digest)
		}
		if _, err = o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{}); err != nil {
			t.Fatalf("Apply: %v", err)
		}
		if g, err = v.Given(ctx, o.Package, o.Values); err != nil || !g.Held || g.Left != "" {
			t.Fatalf("once applied, Given = %+v, %v; want held", g, err)
		}
		if o.Edit == nil {
			return
		}
		o.Edit(t)
		edited, _ := o.Applier.Observe(ctx, o.Package)
		g, err = v.Given(ctx, o.Package, o.Values)
		if err != nil || g.Held {
			t.Fatalf("over an edit by hand, Given = %+v, %v; want not held", g, err)
		}
		if g.Left == "" {
			return
		}
		_, err = o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{})
		if now, _ := o.Applier.Observe(ctx, o.Package); err == nil || err.Error() != g.Left || now.Digest != edited.Digest {
			t.Fatalf("Apply said %v, the fingerprint %s then %s; want Given's sentence %q and the edit as it was", err, edited.Digest, now.Digest, g.Left)
		}
	})

	t.Run("an edit by hand survives Undo", func(t *testing.T) {
		o := open(t)
		if o.Edit == nil {
			t.Skip("nothing of this setting can be edited by hand")
		}
		if _, err := o.Applier.Apply(ctx, o.Package, o.Values, settings.Write{}); err != nil {
			t.Fatalf("Apply: %v", err)
		}
		o.Edit(t)
		edited, _ := o.Applier.Observe(ctx, o.Package)
		_, err := o.Applier.Undo(ctx, o.Package)
		_, keeps := o.Applier.(contract.Keeper)
		switch {
		case err == nil, errors.Is(err, contract.ErrNoUndo):
		case keeps && errors.Is(err, contract.ErrKept):
		default:
			t.Fatalf("Undo: %v; want nil or ErrNoUndo, or ErrKept from a contract.Keeper", err)
		}
		if now, _ := o.Applier.Observe(ctx, o.Package); now.Digest != edited.Digest {
			t.Fatalf("Undo took the owner's edit: %s, then %s", edited.Digest, now.Digest)
		}
	})
}
