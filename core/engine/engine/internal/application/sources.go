package application

import (
	"context"
	"encoding/json"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/kernel/record"
)

// value: the store of the shared sources, one row per source, keyed by its name. Only the owner can follow one again,
// so a reset never reaches it.
var Followed = record.Declare("sources.followed", record.Kept, contract.SourceDocument)

// value: the shared sources, kept in the memory of the engine.
type Sources struct {
	Book record.Book[contract.Source]
}

func OpenSources(shelf record.Shelf) Sources {
	return Sources{Book: record.Open(Followed, contract.SourceDocument, shelf)}
}

func (s Sources) List(ctx context.Context) ([]contract.Source, error) {
	entries, damaged, err := s.Book.List(ctx)
	if err != nil {
		return nil, err
	}
	if len(damaged) > 0 {
		_, _, err := s.Book.Get(ctx, damaged[0])
		return nil, err
	}
	listed := make([]contract.Source, len(entries))
	for i, entry := range entries {
		listed[i] = entry.Document
	}
	return listed, nil
}

func (s Sources) Get(ctx context.Context, name string) (contract.Source, bool, error) {
	return s.Book.Get(ctx, name)
}

func (s Sources) Follow(ctx context.Context, source contract.Source) error {
	return s.Book.Amend(ctx, source.Name, func(current contract.Source, found bool) ([]byte, error) {
		if found && current.Address != source.Address {
			return nil, contract.ErrTaken
		}
		return json.Marshal(source)
	})
}

func (s Sources) Forget(ctx context.Context, name string) error {
	return s.Book.Delete(ctx, name)
}
