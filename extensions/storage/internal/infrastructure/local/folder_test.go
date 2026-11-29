package local_test

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"spwn.sh/extensions/storage/internal/application/contract"
	"spwn.sh/extensions/storage/internal/application/contract/contracttest"
	"spwn.sh/extensions/storage/internal/infrastructure/local"
)

func TestTheHostKeepsImages(t *testing.T) {
	contracttest.Images(t, func(t *testing.T, sizes ...int) (contract.Images, string) {
		folder := filepath.Join(t.TempDir(), "images")
		for i, size := range sizes {
			if err := os.MkdirAll(folder, 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(folder, strconv.Itoa(i)+".img"), make([]byte, size), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		return local.Host{}, folder
	})
}
