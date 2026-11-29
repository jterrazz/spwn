package fake_test

import (
	"testing"

	"spwn.sh/extensions/storage/internal/application/contract"
	"spwn.sh/extensions/storage/internal/application/contract/contracttest"
	"spwn.sh/extensions/storage/internal/infrastructure/fake"
)

func TestTheFakeKeepsImages(t *testing.T) {
	contracttest.Images(t, func(_ *testing.T, sizes ...int) (contract.Images, string) {
		return fake.Images{Folders: map[string][]int{"images": sizes}}, "images"
	})
}
