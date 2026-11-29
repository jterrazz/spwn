package fake_test

import (
	"testing"

	"spwn.sh/extensions/storage/internal/application/ports"
	"spwn.sh/extensions/storage/internal/application/ports/portstest"
	"spwn.sh/extensions/storage/internal/infrastructure/fake"
)

func TestTheFakeKeepsImages(t *testing.T) {
	portstest.Images(t, func(_ *testing.T, sizes ...int) (ports.Images, string) {
		return fake.Images{Folders: map[string][]int{"images": sizes}}, "images"
	})
}
