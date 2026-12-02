package application

import (
	"context"
	"fmt"
	"slices"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/contract"
	"spwn.sh/extensions/activity/internal/application/gateway"
	"spwn.sh/extensions/activity/internal/domain"
)

type Work struct {
	Meter gateway.Meter
}

// value: the job the core runs at every beat of its clock. It is told the time and never reads it: it reads the machine
// when a sample is due, and has the core remember it; a machine that is not read leaves a gap that says why, and the
// job fails with that reason.
func (w Work) Sample(ctx context.Context, machine extension.Machine, at time.Time) error {
	kept, err := extension.HistoryOf[contract.Sample](ctx, machine, contract.Samples)
	if err != nil {
		return err
	}
	if len(kept) > 0 {
		last, err := time.Parse(time.RFC3339, kept[len(kept)-1].At)
		if err == nil && !domain.Due(last.Unix(), at.Unix(), extension.ConfigurationOf[contract.Configuration](machine).Every) {
			return nil
		}
	}
	sample := contract.Sample{At: at.UTC().Format(time.RFC3339)}
	reading, read := w.Meter.Read(ctx, machine)
	if read != nil {
		sample.Unread = contract.Unreadable.Because(machine.Name(), read).Said()
	} else {
		memory, disk := contract.Size(reading.Memory), contract.Size(reading.Disk)
		sample.System, sample.Busy, sample.Memory, sample.Disk = string(reading.System), &reading.Busy, &memory, &disk
		sample.Written, sample.Received = &reading.Written, &reading.Received
	}
	if err := extension.Remember(ctx, machine, contract.Samples, sample); err != nil {
		return err
	}
	return read
}

// value: what was kept of the machine over the span, never a reading of it now: a page is drawn without waiting on a
// far machine.
func (w Work) Read(ctx context.Context, machine extension.Machine, shown contract.Shown) (contract.Activity, error) {
	span := shown.Span
	if span == "" {
		span = contract.Spans[0]
	}
	if !slices.Contains(contract.Spans, span) {
		return contract.Activity{}, contract.UnknownSpan.Because(span, fmt.Errorf("the spans are %v", contract.Spans))
	}
	long, _ := time.ParseDuration(span)
	kept, err := extension.HistoryOf[contract.Sample](ctx, machine, contract.Samples)
	if err != nil {
		return contract.Activity{}, contract.Unreadable.Because(machine.Name(), err)
	}
	activity := contract.Activity{Machine: machine.Name(), Span: span, Samples: []contract.Sample{}, Rates: []contract.Rate{}}
	if len(kept) == 0 {
		return activity, nil
	}
	newest, err := time.Parse(time.RFC3339, kept[len(kept)-1].At)
	if err != nil {
		return contract.Activity{}, contract.Unreadable.Because(machine.Name(), err)
	}
	var busy []int
	var before *contract.Sample
	var then time.Time
	for _, sample := range kept {
		at, err := time.Parse(time.RFC3339, sample.At)
		if err != nil {
			return contract.Activity{}, contract.Unreadable.Because(machine.Name(), err)
		}
		if !domain.Within(at.Unix(), newest.Unix(), int64(long.Seconds())) {
			continue
		}
		activity.Samples = append(activity.Samples, sample)
		if sample.Busy != nil {
			busy = append(busy, *sample.Busy)
			activity.System, activity.Now, activity.Memory, activity.Disk = sample.System, sample.Busy, sample.Memory, sample.Disk
			activity.Written, activity.Received = nil, nil
		}
		if rate, moved := rated(before, sample, at.Unix()-then.Unix()); moved {
			activity.Rates = append(activity.Rates, rate)
			activity.Written, activity.Received = &rate.Written, &rate.Received
		}
		before, then = &sample, at
	}
	if peak, mean, read := domain.Summary(busy); read {
		activity.Peak, activity.Mean = &peak, &mean
	}
	return activity, nil
}

// invariant: a rate is taken between two samples kept in a row, each having read both counts; a gap between them, or
// a count that went back, gives none.
func rated(before *contract.Sample, after contract.Sample, seconds int64) (contract.Rate, bool) {
	if before == nil || before.Written == nil || before.Received == nil || after.Written == nil || after.Received == nil {
		return contract.Rate{}, false
	}
	written, wrote := domain.Rate(*before.Written, *after.Written, seconds)
	received, came := domain.Rate(*before.Received, *after.Received, seconds)
	if !wrote || !came {
		return contract.Rate{}, false
	}
	return contract.Rate{At: after.At, Written: written, Received: received}, true
}

func (w Work) Overloaded(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	limit := extension.ConfigurationOf[contract.Configuration](machine).Overloaded
	kept, err := extension.HistoryOf[contract.Sample](ctx, machine, contract.Samples)
	busy := make([]*int, len(kept))
	for i, sample := range kept {
		busy[i] = sample.Busy
	}
	switch {
	case err != nil:
		return []extension.Finding{{Says: "the samples of " + machine.Name() + " could not be read", Repair: "run `activity show " + machine.Name() + "`"}}, nil
	case domain.Overloaded(busy, limit):
		return []extension.Finding{{
			Says:   fmt.Sprintf("%s is overloaded: its last %d samples keep more than %d%% of its processors busy", machine.Name(), domain.Streak, limit),
			Repair: "run `activity show " + machine.Name() + "`, then stop what works too hard on it",
		}}, nil
	}
	return nil, nil
}

// value: the one line the menu bar says of a machine at work, over the span a page opens on: a flat line, whose peak
// is its mean, names no peak.
func (w Work) Brief(ctx context.Context, machine extension.Machine) (string, error) {
	activity, err := w.Read(ctx, machine, contract.Shown{})
	switch {
	case err != nil:
		return "", err
	case len(activity.Samples) == 0:
		return "not sampled yet", nil
	case activity.Samples[len(activity.Samples)-1].Busy == nil:
		return "not read: " + activity.Samples[len(activity.Samples)-1].Unread, nil
	case *activity.Peak == *activity.Mean:
		return fmt.Sprintf("%d%% busy", *activity.Now), nil
	}
	return fmt.Sprintf("%d%% busy, %d%% at its peak", *activity.Now, *activity.Peak), nil
}
