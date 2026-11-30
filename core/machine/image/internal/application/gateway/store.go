package gateway

import (
	"context"
	"encoding/json"

	"spwn.sh/core/machine/image/internal/domain"
)

// value: where the images of this Mac are held, whatever the technology.
type Store interface {
	// invariant: an image is held when its guest is there and its record says it was fetched; a guest with no record,
	// or a record with no guest, is no image held.
	Held(ctx context.Context, name string) (domain.Held, bool, error)
	// invariant: it returns once the image is held at that source, fetched by its digest; one held at another source
	// is replaced only once it is stopped, and one whose guest runs is `contract.Running`.
	Fetch(ctx context.Context, image domain.Known) error
	// invariant: it returns once the image's guest and its record are gone, the guest first, so a delete that fails
	// leaves the image known; one whose guest runs is `contract.Running`, and never stopped for it.
	Delete(ctx context.Context, name string) error
	// value: the images built here that the memory keeps a record of, by name, whether their guest is there or not.
	Built(ctx context.Context) (map[string]domain.Held, error)
	// value: the record the memory keeps of an image, whether its guest is there or not and its fetch or its build
	// ended or not.
	Recorded(ctx context.Context, name string) (domain.Held, bool, error)
	// invariant: it returns once the image is held as its recipe builds it, or else leaves no guest and no record of
	// the build: neither the image nor its build guest. An image held before is replaced only once it is stopped, and
	// one whose guest runs is `contract.Running`.
	Build(ctx context.Context, recipe domain.Recipe) error
}

// value: the Machinefiles of the project, read as the Machinefile's own brick reads them: each key a file declares,
// its chain resolved, with the document under it.
type Recipes func(ctx context.Context, file string) (map[string]json.RawMessage, error)
