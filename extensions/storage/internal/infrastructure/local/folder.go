package local

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
)

// value: the images kept in a folder of this host. It is the one place of the extension that touches the host's
// files, which the grant `host-files` declares; which folder is the configuration's to say.
type Host struct{}

func (Host) Kept(_ context.Context, folder string) (int64, error) {
	var kept int64
	err := filepath.WalkDir(folder, func(_ string, entry fs.DirEntry, err error) error {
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
