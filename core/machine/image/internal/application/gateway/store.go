package gateway

import (
	"context"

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
}
