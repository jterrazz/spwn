package fake

import (
	"context"
	"errors"
)

// value: a place held in memory: the sizes of the images each folder keeps. Broken makes it unreadable.
type Images struct {
	Folders map[string][]int
	Broken  bool
}

func (i Images) Kept(_ context.Context, folder string) (int64, error) {
	if i.Broken {
		return 0, errors.New("the folder of images is closed")
	}
	var kept int64
	for _, size := range i.Folders[folder] {
		kept += int64(size)
	}
	return kept, nil
}
