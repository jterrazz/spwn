package fake_test

import (
	"testing"

	"spwn.sh/extensions/storage/internal/application/gateway"
	"spwn.sh/extensions/storage/specs/fake"
	"spwn.sh/extensions/storage/specs/gatewaytest"
)

func TestTheFakeKeepsImages(t *testing.T) {
	gatewaytest.Images(t, func(_ *testing.T, sizes ...int) (gateway.Images, string) {
		return fake.Images{Folders: map[string][]int{"images": sizes}}, "images"
	})
}
