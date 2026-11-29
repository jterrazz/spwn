package application

import (
	"context"
	"fmt"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/activity/contract"
	needs "spwn.sh/extensions/activity/internal/application/contract"
	"spwn.sh/extensions/activity/internal/domain"
)

type Work struct {
	Meter needs.Meter
}

// value: the job the core runs at every beat of its clock. It is told the time and never reads it: it measures the
// machine when a sample is due, and has the core remember it.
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
	busy, err := w.Meter.Busy(ctx, machine)
	if err != nil {
		return err
	}
	return extension.Remember(ctx, machine, contract.Samples, contract.Sample{At: at.UTC().Format(time.RFC3339), Busy: busy})
}

func (w Work) Read(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Activity, error) {
	kept, busy, err := w.kept(ctx, machine)
	if err != nil {
		return contract.Activity{}, contract.Unreadable.Because(machine.Name(), err)
	}
	now, peak, mean := domain.Summary(busy)
	return contract.Activity{Machine: machine.Name(), Now: now, Peak: peak, Mean: mean, Samples: kept}, nil
}

func (w Work) Overloaded(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	limit := extension.ConfigurationOf[contract.Configuration](machine).Overloaded
	_, busy, err := w.kept(ctx, machine)
	switch {
	case err != nil:
		return []extension.Finding{{Says: "the samples of " + machine.Name() + " could not be read", Repair: "run `activity read " + machine.Name() + "`"}}, nil
	case domain.Overloaded(busy, limit):
		says := fmt.Sprintf("%s is overloaded: its last %d samples keep more than %d%% of its processors busy", machine.Name(), domain.Streak, limit)
		return []extension.Finding{{Says: says, Repair: "run `activity read " + machine.Name() + "`, then stop what works too hard on it"}}, nil
	}
	return nil, nil
}

// value: the one line the menu bar says of a machine at work.
func (w Work) Glance(ctx context.Context, machine extension.Machine) (string, error) {
	_, busy, err := w.kept(ctx, machine)
	switch {
	case err != nil:
		return "", err
	case len(busy) == 0:
		return "not sampled yet", nil
	}
	now, peak, _ := domain.Summary(busy)
	return fmt.Sprintf("%d%% busy, %d%% at its peak", now, peak), nil
}

func (w Work) kept(ctx context.Context, machine extension.Machine) ([]contract.Sample, []int, error) {
	kept, err := extension.HistoryOf[contract.Sample](ctx, machine, contract.Samples)
	if err != nil {
		return nil, nil, err
	}
	samples, busy := make([]contract.Sample, len(kept)), make([]int, len(kept))
	for i, sample := range kept {
		samples[i], busy[i] = sample, sample.Busy
	}
	return samples, busy, nil
}
