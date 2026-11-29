package local

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
)

// value: the images kept in a folder of this host, `.spwn/images` under the project. The zero value is the current
// folder. It is the one place that touches the host's files, which the grant `host-files` declares.
type Folder struct {
	Root string
}

func (f Folder) Kept(context.Context) (int64, error) {
	var kept int64
	err := filepath.WalkDir(filepath.Join(f.Root, ".spwn", "images"), func(_ string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		kept += info.Size()
		return nil
	})
	if errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	return kept, err
}
