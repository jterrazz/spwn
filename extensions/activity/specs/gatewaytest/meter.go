package gatewaytest

import (
	"context"
	"testing"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/internal/application/gateway"
	"spwn.sh/extensions/activity/internal/domain"
)

// value: the readings every adapter is held to: a Linux machine at rest, one with more to run than processors, and a
// Mac at work. Each size is whole pages of a Mac, and each count written whole sectors of a disk, so every system can
// hold it exactly.
var Readings = []domain.Reading{
	{System: domain.Linux, Busy: 0, Memory: domain.Size{Used: 1 << 30, Total: 4 << 30}, Disk: domain.Size{Used: 5 << 30, Total: 32 << 30}, Written: 1 << 30, Received: 3 << 20},
	{System: domain.Linux, Busy: 250, Memory: domain.Size{Used: 3 << 30, Total: 4 << 30}, Disk: domain.Size{Used: 31 << 30, Total: 32 << 30}, Written: 8 << 30, Received: 0},
	{System: domain.MacOS, Busy: 37, Memory: domain.Size{Used: 6 << 30, Total: 16 << 30}, Disk: domain.Size{Used: 100 << 30, Total: 460 << 30}, Written: 7 << 30, Received: 900 << 20},
}

// invariant: every adapter of Meter passes this suite, the fake included. open answers a meter and a machine that
// reads as the reading given; silent, a machine that says nothing.
func Meter(t *testing.T, open func(t *testing.T, reading domain.Reading, silent bool) (gateway.Meter, extension.Machine)) {
	ctx := context.Background()

	t.Run("a machine at work is read whole: its system, how busy it is, its memory, its disk, what it wrote and received", func(t *testing.T) {
		for _, want := range Readings {
			meter, machine := open(t, want, false)
			if got, err := meter.Read(ctx, machine); err != nil || got != want {
				t.Errorf("got %+v, %v\nwant %+v", got, err, want)
			}
		}
	})
	t.Run("a machine that says nothing is an error that says why, never a zero", func(t *testing.T) {
		meter, machine := open(t, Readings[0], true)
		if got, err := meter.Read(ctx, machine); err == nil || err.Error() == "" {
			t.Errorf("got %+v and no reason", got)
		}
	})
}
