package contracttest

import (
	"context"
	"testing"

	"spwn.sh/extensions/storage/internal/application/contract"
)

// invariant: every adapter of Images passes this suite, the fake included. open answers a place and the folder of it
// that keeps exactly the images it is given, each by its size in bytes.
func Images(t *testing.T, open func(t *testing.T, sizes ...int) (contract.Images, string)) {
	ctx := context.Background()

	t.Run("a folder that is not there yet keeps zero", func(t *testing.T) {
		images, folder := open(t)
		if kept, err := images.Kept(ctx, folder); err != nil || kept != 0 {
			t.Errorf("got %d, %v", kept, err)
		}
	})
	t.Run("what is kept is the sum of the images", func(t *testing.T) {
		images, folder := open(t, 300, 700, 24)
		if kept, err := images.Kept(ctx, folder); err != nil || kept != 1024 {
			t.Errorf("got %d, %v", kept, err)
		}
	})
}
