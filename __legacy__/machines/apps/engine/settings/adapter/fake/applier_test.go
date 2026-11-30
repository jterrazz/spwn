package fake_test

import (
	"context"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/adapter/fake"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract/contracttest"
)

func TestApplier(t *testing.T) {
	contracttest.Applier(t, func(*testing.T) contracttest.Opened {
		a := fake.NewApplier(catalog.EffectDotfile)
		return contracttest.Opened{Applier: a, Package: catalog.Setting{Name: "starship", Effect: catalog.Dotfiles{}}, Edit: func(*testing.T) { a.Edit("starship", "yours") }}
	})
}

func TestTheValuesGivenAreHeldOnlyWhileTheFakeHoldsWhatItsApplyWrites(t *testing.T) {
	ctx := context.Background()
	a := fake.NewApplier(catalog.EffectDotfile)
	it := catalog.Setting{Name: "starship", Effect: catalog.Dotfiles{}}
	values := map[string]string{"theme": "plain"}
	if got, err := a.Given(ctx, it, values); err != nil || got.Held || got.Left != "" {
		t.Fatalf("with nothing there, Given = %+v, %v; want neither held nor left", got, err)
	}
	if _, err := a.Apply(ctx, it, values, settings.Write{}); err != nil {
		t.Fatal(err)
	}
	if got, _ := a.Given(ctx, it, values); !got.Held {
		t.Fatalf("after its apply, Given = %+v; want held", got)
	}
	a.Edit("starship", "yours")
	if got, _ := a.Given(ctx, it, values); got.Held || got.Left != "" {
		t.Fatalf("over the owner's text, Given = %+v; want not held, and nothing left: the fake's apply writes over it", got)
	}
}
