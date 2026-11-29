package portstest

import (
	"context"
	"testing"

	"spwn.sh/extensions/storage/internal/application/ports"
)

// invariant: every adapter of Images passes this suite, the fake included. open answers a place that keeps exactly
// the images it is given, each by its size in bytes.
func Images(t *testing.T, open func(t *testing.T, sizes ...int) ports.Images) {
	ctx := context.Background()

	t.Run("a place that holds nothing yet keeps zero", func(t *testing.T) {
		if kept, err := open(t).Kept(ctx); err != nil || kept != 0 {
			t.Errorf("got %d, %v", kept, err)
		}
	})
	t.Run("what is kept is the sum of the images", func(t *testing.T) {
		if kept, err := open(t, 300, 700, 24).Kept(ctx); err != nil || kept != 1024 {
			t.Errorf("got %d, %v", kept, err)
		}
	})
}
