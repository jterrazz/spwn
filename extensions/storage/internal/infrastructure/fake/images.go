package fake

import (
	"context"
	"errors"
)

// value: a place held in memory: the sizes of the images it keeps. Broken makes it unreadable.
type Images struct {
	Sizes  []int
	Broken bool
}

func (i Images) Kept(context.Context) (int64, error) {
	if i.Broken {
		return 0, errors.New("the folder of images is closed")
	}
	var kept int64
	for _, size := range i.Sizes {
		kept += int64(size)
	}
	return kept, nil
}
