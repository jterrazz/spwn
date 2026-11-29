package contract

import "context"

// value: where the host keeps the images of its machines, whatever the place.
type Images interface {
	// invariant: what the folder keeps is answered in bytes; a folder that is not there yet keeps zero.
	Kept(ctx context.Context, folder string) (bytes int64, err error)
}
