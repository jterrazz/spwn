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

// value: a folder of a machine's home that its tool rebuilds: the plugin it is the cache of, what goes when it is
// freed, and where it is, from the home.
type Cache struct {
	Plugin string
	Goes   string
	Folder string
}

// value: the caches a machine's home may hold, in the order the page lists them. Docker's are its engine's, read by
// no folder, so it has none here yet.
var Caches = []Cache{
	{Plugin: "xcode", Goes: "derived data", Folder: "Library/Developer/Xcode/DerivedData"},
	{Plugin: "homebrew", Goes: "downloads", Folder: "Library/Caches/Homebrew"},
	{Plugin: "npm", Goes: "npm cache", Folder: ".npm/_cacache"},
}

// value: what one read of a folder's size said: its megabytes, that it is not there, or that it could not be read.
type Sized int

const (
	Absent Sized = -1
	Unread Sized = -2
)

// invariant: a folder is sized from what `du -skP` printed and how it ended: the kilobytes its first line opens
// with, counted in whole megabytes; a folder it says is not there is absent, and every other answer is unread,
// never a size.
func Size(exit int, printed string) Sized {
	if exit != 0 {
		if strings.Contains(printed, "No such file or directory") {
			return Absent
		}
		return Unread
	}
	first, _, _ := strings.Cut(strings.TrimSpace(printed), "\n")
	fields := strings.Fields(first)
	if len(fields) == 0 {
		return Unread
	}
	kilobytes, err := strconv.ParseInt(fields[0], 10, 64)
	if err != nil || kilobytes < 0 {
		return Unread
	}
	return Sized(Megabytes(kilobytes * 1024))
}

// invariant: megabytes are whole, and a file that takes any space counts for one.
func Megabytes(bytes int64) int {
	return int((bytes + 1024*1024 - 1) / (1024 * 1024))
}
