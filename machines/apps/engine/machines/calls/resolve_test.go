package calls_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/core/call"
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	model "github.com/jterrazz/studio-station/apps/engine/machines"
	machinesfake "github.com/jterrazz/studio-station/apps/engine/machines/adapter/fake"
	machines "github.com/jterrazz/studio-station/apps/engine/machines/calls"
	machinescontract "github.com/jterrazz/studio-station/apps/engine/machines/contract"
	setupcontract "github.com/jterrazz/studio-station/apps/engine/setup/contract"
)

var errUnread = errors.New("preferences.json does not read")

type failingPrefs struct {
	memoryPrefs
	left   *int
	failed *bool
}

func (p failingPrefs) Read(group string, v any) error {
	// value: preferences that read `left` more times, then never.
	if *p.left <= 0 {
		*p.failed = true
		return errUnread
	}
	*p.left--
	return p.memoryPrefs.Read(group, v)
}

func TestANameWhoseHolderCannotBeReadIsNeverSaidToNameNoMachine(t *testing.T) {
	// invariant: a name this Mac's records do not hold is "no machine" only
	// once All machines was read. While its preferences stop reading at any
	// read of the resolution, the name is refused as that failure or as
	// `remote.unchecked`, for the ssh target and the pipe alike, and the
	// read that fails inside All machines is the one that says unchecked.
	for _, how := range []struct {
		verb string
		ask  func(context.Context, *machines.Machinist) error
	}{
		{"resolve", func(ctx context.Context, m *machines.Machinist) error { _, err := m.Resolve(ctx, "nope"); return err }},
		{"pipe", func(ctx context.Context, m *machines.Machinist) error { _, err := m.CheckPipe(ctx, "nope"); return err }},
	} {
		unchecked, whole := 0, false
		for reads := 0; reads < 60 && !whole; reads++ {
			left, failed := reads, false
			stored := memoryPrefs{}
			set := machines.Prefs{Name: setupcontract.Name(stored), Macs: machinescontract.Macs(stored), VMUser: machinescontract.VMUser(stored)}
			if err := set.Name.Set("laptop"); err != nil {
				t.Fatal(err)
			}
			if err := set.Macs.Set(map[string]model.MacRecord{"mac-mini": {}}); err != nil {
				t.Fatal(err)
			}
			prefs := failingPrefs{memoryPrefs: stored, left: &left, failed: &failed}
			p := machines.Prefs{Name: setupcontract.Name(prefs), Macs: machinescontract.Macs(prefs), VMUser: machinescontract.VMUser(prefs)}
			ask := func(_ context.Context, macs []string, answered func(string, model.MacView)) {
				for _, mac := range macs {
					answered(mac, model.MacView{Name: mac, Reachable: true})
				}
			}
			m := machines.New(&stillMac{at: time.Unix(0, 0)}, nil, p, machinesfake.NewStore(), noTailnet{}, nil, nil, nil, machines.Options{ThisMachine: catalog.Mac, Ask: ask})
			err := how.ask(context.Background(), m)
			var refused *fail.Error
			var unknown *model.UnknownMachineError
			switch {
			case !failed:
				whole = true
				if !errors.As(err, &unknown) {
					t.Errorf("%s with every read answered: %v; want no machine named nope", how.verb, err)
				}
			case errors.As(err, &refused) && refused.Code == call.Unchecked:
				unchecked++
				if refused.Subject != "nope" {
					t.Errorf("%s after %d reads: unchecked %q; want nope", how.verb, reads, refused.Subject)
				}
			case errors.Is(err, errUnread):
			default:
				t.Errorf("%s after %d reads: %v; want the failed read or remote.unchecked, never a name no machine bears", how.verb, reads, err)
			}
		}
		if !whole || unchecked == 0 {
			t.Errorf("%s: read whole %v, unchecked %d times; want a run that reads everything and one that fails inside All machines", how.verb, whole, unchecked)
		}
	}
}

func TestANameNoMacListsWhileAMacDidNotAnswerCannotBeChecked(t *testing.T) {
	// invariant: "no machine" is said of a name only once every other Mac
	// answered. While one did not, a name no Mac lists may be that Mac's:
	// it is `remote.unchecked`, bare or with that Mac in its address.
	stored := memoryPrefs{}
	p := machines.Prefs{Name: setupcontract.Name(stored), Macs: machinescontract.Macs(stored), VMUser: machinescontract.VMUser(stored)}
	if err := p.Name.Set("laptop"); err != nil {
		t.Fatal(err)
	}
	if err := p.Macs.Set(map[string]model.MacRecord{"mac-mini": {}}); err != nil {
		t.Fatal(err)
	}
	silent := func(context.Context, []string, func(string, model.MacView)) {}
	m := machines.New(&stillMac{at: time.Unix(0, 0)}, nil, p, machinesfake.NewStore(), noTailnet{}, nil, nil, nil, machines.Options{ThisMachine: catalog.Mac, Ask: silent})
	for _, typed := range []string{"nope", "nope.mac-mini"} {
		_, err := m.Resolve(context.Background(), typed)
		var refused *fail.Error
		if !errors.As(err, &refused) || refused.Code != call.Unchecked || refused.Subject != typed {
			t.Errorf("%s with mac-mini silent: %v; want remote.unchecked of %s", typed, err, typed)
		}
	}
}
