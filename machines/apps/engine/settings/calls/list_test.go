package calls_test

import (
	"context"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/calls"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

// value: an effect in place on the machine, whose apply of the values
// given would answer given; asked keeps the values it was read against.
type valued struct {
	contract.Applier
	given settings.Given
	asked map[string]string
}

func (*valued) Kind() catalog.EffectKind { return catalog.EffectTouch }
func (*valued) Observe(context.Context, catalog.Setting) (settings.Observation, error) {
	return settings.Observation{State: catalog.StateOK}, nil
}
func (v *valued) Given(_ context.Context, _ catalog.Setting, values map[string]string) (settings.Given, error) {
	v.asked = values
	return v.given, nil
}

func listed(t *testing.T, d calls.Deps, in calls.ListIn) settings.Row {
	t.Helper()
	updates, err := calls.List.Run(context.Background(), d, in, nil)
	if err != nil {
		t.Fatal(err)
	}
	var last []settings.Row
	for u := range updates {
		if u.Err != nil {
			t.Fatal(u.Err)
		}
		last = u.Value
	}
	for _, r := range last {
		if r.Name == touched.Name {
			return r
		}
	}
	t.Fatalf("no row of %s in %+v", touched.Name, last)
	return settings.Row{}
}

func TestAListGivenValuesReadsTheRowAgainstThem(t *testing.T) {
	left := "the value is yours: it is left as it is"
	v := &valued{given: settings.Given{Left: left}}
	d := deps()
	d.Applied = never{}
	d.Appliers = contract.NewAppliers(v)
	d.Now = func() time.Time { return time.Unix(0, 0) }
	if row := listed(t, d, calls.ListIn{}); row.State != settings.StateApplied || v.asked != nil {
		t.Fatalf("with no value given the row reads %s %q, asked %v; want applied, as it reads alone", row.State, row.Why, v.asked)
	}
	values := map[string]string{"size": "48"}
	row := listed(t, d, calls.ListIn{Values: map[string]map[string]string{touched.Name: values}})
	if row.State != settings.StateNotApplied || row.Why != left {
		t.Fatalf("the row reads %s %q; want not applied, with the sentence of what apply leaves", row.State, row.Why)
	}
	if v.asked["size"] != "48" {
		t.Fatalf("read against %v; want the values given for it", v.asked)
	}
	v.given = settings.Given{Held: true}
	if row := listed(t, d, calls.ListIn{Values: map[string]map[string]string{touched.Name: values}}); row.State != settings.StateApplied {
		t.Fatalf("holding the values given, the row reads %s; want applied", row.State)
	}
}
