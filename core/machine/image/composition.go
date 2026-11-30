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

// value: the key `vm` of a Machinefile, which this brick gives: the words of it a build reads, `vm.image.from`, the
// base an image starts from, and `vm.image.bake`, the plugins baked into it. It is planned in the image phase alone,
// which `images build` carries out on its build guest: an apply never reaches it. The plugins it bakes are installed
// by the key that installs plugins, handed here as installs, through that key's own path, its record and its
// refusals; a document of `vm` this brick does not read is refused, by the plan and by a validation alike.
func KeyOf(installs extension.Key) extension.Key {
	return extension.Key{
		Name:  domain.Key,
		Phase: extension.PhaseImage,
		Accepts: func(wanted json.RawMessage) error {
			_, err := domain.Read(wanted)
			return err
		},
		Prepare: func(ctx context.Context, machine extension.Machine, wanted json.RawMessage, _ []string) (extension.Prepared, error) {
			return baked(ctx, machine, wanted, installs)
		},
		Plan: func(ctx context.Context, machine extension.Machine, wanted json.RawMessage) ([]extension.Step, error) {
			prepared, err := baked(ctx, machine, wanted, installs)
			return prepared.Steps, err
		},
	}
}

// invariant: what an image bakes is installed by the plugins key alone, handed exactly the list `vm.image.bake` says:
// nothing else is taken back, and a list with no key to install it is refused, never skipped.
func baked(ctx context.Context, machine extension.Machine, wanted json.RawMessage, installs extension.Key) (extension.Prepared, error) {
	if len(wanted) == 0 || string(wanted) == "null" {
		return extension.Prepared{}, nil
	}
	vm, err := domain.Read(wanted)
	if err != nil || len(vm.Image.Bake) == 0 {
		return extension.Prepared{}, err
	}
	if installs.Prepare == nil {
		return extension.Prepared{}, contract.NoRecipe.Of("vm.image.bake: no key installs a plugin here")
	}
	listed, err := json.Marshal(vm.Image.Bake)
	if err != nil {
		return extension.Prepared{}, err
	}
	return installs.Prepare(ctx, machine, listed, nil)
}

// value: whether a machine made from the image of that name is locked down before it reaches the network, as this
// build declares the image, or, for an image built here, as its record says the system it runs, read from the memory
// on shelf; an image this build neither fetches nor built declares none.
func Locks(shelf record.Shelf) func(ctx context.Context, name string) (bool, error) {
	return application.Images{Known: domain.Fetched, Store: own.Images{Book: record.Open(own.Store, own.Document, shelf)}}.Locks
}
