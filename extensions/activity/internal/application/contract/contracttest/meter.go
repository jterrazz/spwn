package contracttest

import (
	"context"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/application/contract"
)

// invariant: every adapter of Meter passes this suite, the fake included. open answers a meter and a machine that
// keeps that share of its processors busy; silent, a machine that does not say it.
func Meter(t *testing.T, open func(t *testing.T, busy int, silent bool) (contract.Meter, extension.Machine)) {
	ctx := context.Background()

	t.Run("a machine at work is measured in whole percent", func(t *testing.T) {
		for _, percent := range []int{0, 37, 250} {
			meter, machine := open(t, percent, false)
			if busy, err := meter.Busy(ctx, machine); err != nil || busy != percent {
				t.Errorf("a machine %d%% busy: got %d, %v", percent, busy, err)
			}
		}
	})
	t.Run("a machine that does not say it is an error, never a zero", func(t *testing.T) {
		meter, machine := open(t, 0, true)
		if busy, err := meter.Busy(ctx, machine); err == nil {
			t.Errorf("got %d and no error", busy)
		}
	})
}
