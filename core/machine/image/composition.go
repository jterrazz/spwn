package image

import (
	"context"
	"time"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/application"
	"spwn.sh/core/machine/image/internal/application/gateway"
	"spwn.sh/core/machine/image/internal/domain"
	"spwn.sh/core/machine/image/internal/infrastructure/own"
)

// value: the store of the images the engine fetched, kept in its memory.
var Store = own.Store

// value: the images the engine fetches itself, as guests of the hypervisor open answers, each known by its record
// kept on shelf: what a program composes only where its configuration says `tart`.
func Own(open func(ctx context.Context) (hypervisor.Hypervisor, error), shelf record.Shelf, clock func() time.Time) []call.Handler {
	return Over(own.Images{Open: open, Book: record.Open(own.Store, own.Document, shelf), Clock: clock})
}

// value: the images of a Mac whose machines the released Spwn still runs: each call is refused, `image.released`.
func Released() []call.Handler {
	return Over(own.Released{})
}

func Over(store gateway.Store) []call.Handler {
	images := application.Images{Known: domain.Fetched, Store: store}
	return []call.Handler{
		call.Bind(contract.List, images.List),
		call.Bind(contract.Show, images.Show),
		call.Bind(contract.Update, images.Update),
		call.Bind(contract.Delete, images.Delete),
	}
}

// value: whether a machine made from the image of that name is locked down before it reaches the network, as this
// build declares the image; an image this build does not know declares none.
func Lockdown(name string) bool {
	known, err := domain.Find(domain.Fetched, name)
	return err == nil && known.Lockdown
}
