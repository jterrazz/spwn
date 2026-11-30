package application

import (
	"context"

	"spwn.sh/core/engine/system/contract"
)

// value: the files of a machine that is only read: they are read as the files under it are, and nothing is ever
// written, removed or landed there.
type ReadOnly struct {
	Files contract.Files
	// value: the machine, which a refusal names.
	Of string
}

func (r ReadOnly) Read(ctx context.Context, name string, most int) (contract.Read, error) {
	return r.Files.Read(ctx, name, most)
}

func (r ReadOnly) Write(context.Context, string, []byte, contract.Permissions, contract.Seen) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Remove(context.Context, string, contract.Seen) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) List(ctx context.Context, folder string) ([]string, error) {
	return r.Files.List(ctx, folder)
}

func (r ReadOnly) Under(ctx context.Context, name string, folders []string) (bool, error) {
	return r.Files.Under(ctx, name, folders)
}

func (r ReadOnly) Identity(ctx context.Context, folder string) (contract.Identity, error) {
	return r.Files.Identity(ctx, folder)
}

func (r ReadOnly) Make(context.Context, string) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Private(context.Context, string) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Unpack(context.Context, []byte, string, contract.Bounds) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Erase(context.Context, string) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Move(context.Context, string, string) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Exchange(context.Context, string, string) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Discard(context.Context, string) error {
	return contract.ReadOnly.Of(r.Of)
}

func (r ReadOnly) Unlink(context.Context, string, string) error {
	return contract.ReadOnly.Of(r.Of)
}
