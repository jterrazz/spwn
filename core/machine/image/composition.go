package image

import (
	"context"
	"encoding/json"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/record"
	hypervisor "spwn.sh/core/machine/hypervisor/contract"
	"spwn.sh/core/machine/image/contract"
	"spwn.sh/core/machine/image/internal/application"
	"spwn.sh/core/machine/image/internal/application/gateway"
	"spwn.sh/core/machine/image/internal/domain"
	"spwn.sh/core/machine/image/internal/infrastructure/own"
)

// value: the store of the images the engine fetched or built, kept in its memory.
var Store = own.Store

// value: what a build is handed beyond the hypervisor: the record that says Spwn made the build guest, written and
// taken back, and the image phase of a Machinefile carried out on that guest.
type Builds = own.Builds

// value: the images the engine fetches and builds itself, as guests of the hypervisor open answers, each known by its
// record kept on shelf: what a program composes only where its configuration says `tart`. An image is built in a
// guest the builds make Spwn's, from the Machinefiles recipes reads.
func Own(open func(ctx context.Context) (hypervisor.Hypervisor, error), shelf record.Shelf, clock func() time.Time, builds Builds, recipes func(ctx context.Context, file string) (map[string]json.RawMessage, error)) []call.Handler {
	return Over(own.Images{Open: open, Book: record.Open(own.Store, own.Document, shelf), Clock: clock, Builds: builds}, recipes)
}

// value: the images of a Mac whose machines the released Spwn still runs: each call is refused, `image.released`.
func Released() []call.Handler {
	return Over(own.Released{}, nil)
}

func Over(store gateway.Store, recipes gateway.Recipes) []call.Handler {
	images := application.Images{Known: domain.Fetched, Store: store, Recipes: recipes}
	return []call.Handler{
		call.Bind(contract.List, images.List),
		call.Bind(contract.Show, images.Show),
		call.Bind(contract.Update, images.Update),
		call.Bind(contract.Build, images.Build),
		call.Bind(contract.Delete, images.Delete),
	}
}

// value: the key `vm` of a Machinefile, which this brick gives: the word of it a build reads, `vm.image.from`, the
// base an image starts from. It is planned in the image phase and plans no step on a machine: an image is built by
// `images build`, never by an apply; a document of it this brick does not read is refused, by the plan and by a
// validation alike.
var Key = extension.Key{
	Name:  domain.Key,
	Phase: extension.PhaseImage,
	Plan: func(_ context.Context, _ extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
		_, err := domain.Read(wanted)
		return nil, err
	},
	Accepts: func(wanted json.RawMessage) error {
		_, err := domain.Read(wanted)
		return err
	},
}

// value: whether a machine made from the image of that name is locked down before it reaches the network, as this
// build declares the image; an image this build does not know declares none.
func Lockdown(name string) bool {
	known, err := domain.Find(domain.Fetched, name)
	return err == nil && known.Lockdown
}
