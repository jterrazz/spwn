package domain

import (
	"errors"
	"strconv"
	"strings"
)

// value: a disk, in megabytes.
type Disk struct {
	Used int
	Free int
}

// invariant: a disk is read from the last line of what `df -Pk` prints: the third and fourth numbers, in kilobytes.
func Read(printed string) (Disk, error) {
	lines := strings.Split(strings.TrimSpace(printed), "\n")
	fields := strings.Fields(lines[len(lines)-1])
	if len(fields) < 4 {
		return Disk{}, errors.New("the disk did not say what it holds")
	}
	used, errUsed := strconv.Atoi(fields[2])
	free, errFree := strconv.Atoi(fields[3])
	if errUsed != nil || errFree != nil {
		return Disk{}, errors.New("the disk did not say what it holds")
	}
	return Disk{Used: used / 1024, Free: free / 1024}, nil
}

// invariant: a disk is nearly full when less than the given percentage of it is free.
func (d Disk) NearlyFull(percent int) bool {
	return d.Free*100 < (d.Used+d.Free)*percent
}

// invariant: megabytes are whole, and a file that takes any space counts for one.
func Megabytes(bytes int64) int {
	return int((bytes + 1024*1024 - 1) / (1024 * 1024))
}
