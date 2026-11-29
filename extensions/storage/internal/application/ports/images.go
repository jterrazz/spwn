package ports

import "context"

// value: where the host keeps the images of its machines, whatever the place.
type Images interface {
	// invariant: what is kept is answered in bytes; a place that holds nothing yet keeps zero.
	Kept(ctx context.Context) (bytes int64, err error)
}
