package memory

import (
	"context"
	"errors"

	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application/gateway"
)

// value: the shared sources as the record the program hands keeps them.
type Followed struct {
	Record contract.Record
}

func (f Followed) List(ctx context.Context) ([]gateway.Source, error) {
	kept, err := f.Record.List(ctx)
	listed := make([]gateway.Source, len(kept))
	for i, one := range kept {
		listed[i] = gateway.Source(one)
	}
	return listed, err
}

func (f Followed) Get(ctx context.Context, name string) (gateway.Source, bool, error) {
	kept, found, err := f.Record.Get(ctx, name)
	return gateway.Source(kept), found, err
}

func (f Followed) Follow(ctx context.Context, source gateway.Source) error {
	err := f.Record.Follow(ctx, contract.Source(source))
	if errors.Is(err, contract.ErrTaken) {
		return gateway.ErrTaken
	}
	return err
}

func (f Followed) Forget(ctx context.Context, name string) error {
	return f.Record.Forget(ctx, name)
}
