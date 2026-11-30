package application

import (
	"context"
	"encoding/json"
	"slices"
	"sync"
	"time"

	"spwn.sh/core/kernel/record"
	"spwn.sh/primitives/journal/contract"
)

// value: how many appends pass between two passes that forget what the journal no longer keeps.
const every = 256

// value: the journal on the store it is handed, read on the clock it is handed.
type Journal struct {
	Book record.Book[contract.Line]
	Now  func() time.Time

	mutex    sync.Mutex
	appended uint64
}

// value: a line as it is written: its kind first, as the memory judges it.
type written struct {
	Kind string `json:"kind"`
	contract.Line
}

// invariant: an act is one row, added and never rewritten. The first append of a process, then one in `every`, forgets
// what the journal no longer keeps, so it never grows past its bound by more than `every` lines.
func (j *Journal) Keep(ctx context.Context, name string, err error) error {
	now := j.Now()
	line, kept := Of(now, name, err)
	if !kept {
		return nil
	}
	raw, err := json.Marshal(written{Kind: contract.Document.Kind, Line: line})
	if err != nil {
		return err
	}
	rank := j.next()
	if err := j.Book.Put(ctx, Key(now, rank), raw); err != nil {
		return err
	}
	if rank%every != 0 {
		return nil
	}
	return j.forget(ctx, now)
}

func (j *Journal) next() uint64 {
	j.mutex.Lock()
	defer j.mutex.Unlock()
	rank := j.appended
	j.appended++
	return rank
}

func (j *Journal) forget(ctx context.Context, now time.Time) error {
	entries, damaged, err := j.Book.List(ctx)
	if err != nil {
		return err
	}
	keys := make([]string, 0, len(entries)+len(damaged))
	for _, entry := range entries {
		keys = append(keys, entry.Key)
	}
	keys = append(keys, damaged...)
	slices.Sort(keys)
	for _, key := range Forgotten(now, keys) {
		if err := j.Book.Delete(ctx, key); err != nil {
			return err
		}
	}
	return nil
}

func (j *Journal) Show(ctx context.Context, in contract.ShowInput) (contract.Shown, error) {
	oldest, err := Since(j.Now(), in.Since)
	if err != nil {
		return contract.Shown{}, err
	}
	entries, damaged, err := j.Book.List(ctx)
	if err != nil {
		return contract.Shown{}, contract.Unread.Because("the journal", err)
	}
	shown := contract.Shown{Lines: []contract.Line{}, Damaged: []string{}}
	shown.Damaged = append(shown.Damaged, damaged...)
	for _, entry := range entries {
		at, err := time.Parse(time.RFC3339Nano, entry.Document.At)
		if err == nil && at.Before(oldest) {
			continue
		}
		shown.Lines = append(shown.Lines, entry.Document)
	}
	return shown, nil
}

func (j *Journal) Kept(context.Context, contract.KeptInput) (contract.Kept, error) {
	return contract.Kept{Lines: contract.Keeps, Days: contract.Days}, nil
}
