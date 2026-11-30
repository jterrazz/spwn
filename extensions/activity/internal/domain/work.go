package domain

import (
	"errors"
	"math"
	"strconv"
	"strings"
)

// value: how many samples in a row a machine must be over the limit to be said overloaded.
const Streak = 3

// value: the system a machine runs, as the meter that read it says it.
type System string

const (
	Linux System = "linux"
	MacOS System = "macos"
)

// value: a size in bytes: what is used of a whole.
type Size struct {
	Used, Total int64
}

// value: what one reading of a machine found: its system, the share of its processors its load keeps busy in whole
// percent, its memory used and the disk its root is on.
type Reading struct {
	System System
	Busy   int
	Memory Size
	Disk   Size
}

// invariant: a load is the first of the three averages a kernel says, whether it writes them bare, as Linux does, or
// between braces, as a Mac does; a load that is no number, or below zero, is not read.
func Load(said string) (float64, error) {
	fields := strings.Fields(strings.TrimPrefix(strings.TrimSpace(said), "{"))
	if len(fields) == 0 {
		return 0, errors.New("the machine did not say its load")
	}
	load, err := strconv.ParseFloat(fields[0], 64)
	if err != nil || load < 0 {
		return 0, errors.New("the machine did not say its load")
	}
	return load, nil
}

// invariant: a count of processors is one whole number of at least one; anything else is not read.
func Processors(said string) (int, error) {
	count, err := strconv.Atoi(strings.TrimSpace(said))
	if err != nil || count < 1 {
		return 0, errors.New("the machine did not say its processors")
	}
	return count, nil
}

// invariant: how busy a machine is, is the share of its processors its load keeps busy, in whole percent: a machine
// with more to run than processors is over a hundred.
func Busy(load float64, processors int) int {
	return int(math.Round(load * 100 / float64(processors)))
}

// invariant: the memory of a Linux kernel is read from `/proc/meminfo`: all of it, less what the system could hand a
// program, each in kibibytes; a total of zero, or more available than the total, is not read.
func Meminfo(said string) (Size, error) {
	values := map[string]int64{}
	for _, line := range strings.Split(said, "\n") {
		key, rest, found := strings.Cut(line, ":")
		fields := strings.Fields(rest)
		if !found || len(fields) == 0 {
			continue
		}
		if kibibytes, err := strconv.ParseInt(fields[0], 10, 64); err == nil {
			values[key] = kibibytes * 1024
		}
	}
	total, hasTotal := values["MemTotal"]
	available, hasAvailable := values["MemAvailable"]
	if !hasTotal || !hasAvailable || total < 1 || available > total {
		return Size{}, errors.New("the machine did not say its memory")
	}
	return Size{Used: total - available, Total: total}, nil
}

// invariant: the memory a Mac uses is read from `vm_stat` and its whole from `hw.memsize`: what programs hold, less
// what they marked purgeable, with what the kernel wires and what the compressor occupies, each a count of pages of
// the size its first line says. A page size, a count or a whole that is not there is not read, and so is a use past
// the whole.
func Pages(said, memsize string) (Size, error) {
	refused := errors.New("the machine did not say its memory")
	total, err := strconv.ParseInt(strings.TrimSpace(memsize), 10, 64)
	if err != nil || total < 1 {
		return Size{}, refused
	}
	lines := strings.Split(said, "\n")
	head, _, found := strings.Cut(strings.TrimPrefix(lines[0], "Mach Virtual Memory Statistics: (page size of "), " bytes)")
	page, err := strconv.ParseInt(head, 10, 64)
	if !found || err != nil || page < 1 {
		return Size{}, refused
	}
	counts := map[string]int64{}
	for _, line := range lines[1:] {
		label, rest, found := strings.Cut(line, ":")
		count, err := strconv.ParseInt(strings.TrimSuffix(strings.TrimSpace(rest), "."), 10, 64)
		if found && err == nil {
			counts[label] = count
		}
	}
	held := []string{"Anonymous pages", "Pages purgeable", "Pages wired down", "Pages occupied by compressor"}
	for _, label := range held {
		if _, there := counts[label]; !there {
			return Size{}, refused
		}
	}
	used := (counts[held[0]] - counts[held[1]] + counts[held[2]] + counts[held[3]]) * page
	if used < 0 || used > total {
		return Size{}, refused
	}
	return Size{Used: used, Total: total}, nil
}

// invariant: the disk is read from the last line `df -Pk` prints: its size and what is used, the second and third
// fields, in kibibytes; a size of zero, or a use past it, is not read.
func Disk(said string) (Size, error) {
	refused := errors.New("the machine did not say its disk")
	lines := strings.Split(strings.TrimSpace(said), "\n")
	fields := strings.Fields(lines[len(lines)-1])
	if len(lines) < 2 || len(fields) < 3 {
		return Size{}, refused
	}
	size, errSize := strconv.ParseInt(fields[1], 10, 64)
	used, errUsed := strconv.ParseInt(fields[2], 10, 64)
	if errSize != nil || errUsed != nil || size < 1 || used < 0 || used > size {
		return Size{}, refused
	}
	return Size{Used: used * 1024, Total: size * 1024}, nil
}

// invariant: a sample is due when the last one is at least as old as the time between two samples; both moments are
// seconds, and the first sample is always due.
func Due(last, now int64, every int) bool {
	return now-last >= int64(every)
}

// invariant: a sample is within a span when it is younger than the span, counted back from the newest sample kept, so
// a reading never reads the clock; the newest is always within.
func Within(at, newest, span int64) bool {
	return newest-at < span
}

// invariant: over the samples read, the oldest first: the highest, and the mean in whole percent. With none, there is
// neither, never a zero.
func Summary(busy []int) (peak, mean int, read bool) {
	if len(busy) == 0 {
		return 0, 0, false
	}
	sum := 0
	for _, percent := range busy {
		peak = max(peak, percent)
		sum += percent
	}
	return peak, int(math.Round(float64(sum) / float64(len(busy)))), true
}

// invariant: a machine is overloaded when each of its last samples, as many as the streak, was read and is over the
// limit; with fewer samples than the streak, or one of them not read, it is not.
func Overloaded(busy []*int, limit int) bool {
	if len(busy) < Streak {
		return false
	}
	for _, percent := range busy[len(busy)-Streak:] {
		if percent == nil || *percent <= limit {
			return false
		}
	}
	return true
}
