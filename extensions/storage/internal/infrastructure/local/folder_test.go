package local_test

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"spwn.sh/extensions/storage/internal/application/ports"
	"spwn.sh/extensions/storage/internal/application/ports/portstest"
	"spwn.sh/extensions/storage/internal/infrastructure/local"
)

func TestTheFolderKeepsImages(t *testing.T) {
	portstest.Images(t, func(t *testing.T, sizes ...int) ports.Images {
		root := t.TempDir()
		for i, size := range sizes {
			folder := filepath.Join(root, ".spwn", "images")
			if err := os.MkdirAll(folder, 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(folder, strconv.Itoa(i)+".img"), make([]byte, size), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		return local.Folder{Root: root}
	})
}
