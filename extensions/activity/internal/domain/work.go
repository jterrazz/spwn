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
// percent, its memory used and the disk its data is on; then the bytes its disks wrote and its network received since
// it started, which only a second reading turns into a rate.
type Reading struct {
	System   System
	Busy     int
	Memory   Size
	Disk     Size
	Written  int64
	Received int64
}

// value: the name `uname -s` says of each kernel a meter reads.
var Kernels = map[string]System{"Linux": Linux, "Darwin": MacOS}

// invariant: a kernel is told by the name `uname -s` says, and by nothing else; a name no meter reads is not read.
func Kernel(said string) (System, error) {
	system, known := Kernels[strings.TrimSpace(said)]
	if !known {
		return "", errors.New("the machine runs a kernel no meter reads: " + strings.TrimSpace(said))
	}
	return system, nil
}

// invariant: what the disks of a Linux kernel wrote is read from `/proc/diskstats`: the seventh count of each device,
// in sectors of 512 bytes, summed over the disks alone. A loop device, a device of RAM, one the mapper makes, and a
// partition, a device whose name extends the name of another, are not counted, so no byte is counted twice. A line
// that is not a device, or a count that is no number, is not read.
func Diskstats(said string) (int64, error) {
	refused := errors.New("the machine did not say what its disks wrote")
	written := map[string]int64{}
	for _, line := range strings.Split(strings.TrimSpace(said), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 10 {
			return 0, refused
		}
		sectors, err := strconv.ParseInt(fields[9], 10, 64)
		if err != nil || sectors < 0 {
			return 0, refused
		}
		written[fields[2]] = sectors
	}
	var total int64
	for name, sectors := range written {
		if strings.HasPrefix(name, "loop") || strings.HasPrefix(name, "ram") || strings.HasPrefix(name, "dm-") || partition(name, written) {
			continue
		}
		total += sectors * 512
	}
	return total, nil
}

func partition(name string, devices map[string]int64) bool {
	for other := range devices {
		if other != name && strings.HasPrefix(name, other) {
			return true
		}
	}
	return false
}

// invariant: what the network of a Linux kernel received is read from `/proc/net/dev`: the first count after the name
// of each interface, in bytes, summed over every interface but the loopback. A table with no interface, or a count
// that is no number, is not read.
func NetDev(said string) (int64, error) {
	refused := errors.New("the machine did not say what its network received")
	var total int64
	read := false
	for _, line := range strings.Split(said, "\n") {
		name, rest, found := strings.Cut(line, ":")
		name = strings.TrimSpace(name)
		if !found || strings.Contains(name, "|") {
			continue
		}
		fields := strings.Fields(rest)
		if len(fields) == 0 {
			return 0, refused
		}
		bytes, err := strconv.ParseInt(fields[0], 10, 64)
		if err != nil || bytes < 0 {
			return 0, refused
		}
		read = true
		if name != "lo" {
			total += bytes
		}
	}
	if !read {
		return 0, refused
	}
	return total, nil
}

// invariant: what the network of a Mac received is read from `netstat -ib`: the bytes in of the row of each link, the
// fifth count from the end of its line, summed over every link but the loopback; the rows of an address repeat the
// link's and are not counted. A table with no link, or a count that is no number, is not read.
func Netstat(said string) (int64, error) {
	refused := errors.New("the machine did not say what its network received")
	var total int64
	read := false
	for _, line := range strings.Split(said, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 7 || !strings.HasPrefix(fields[2], "<Link#") {
			continue
		}
		bytes, err := strconv.ParseInt(fields[len(fields)-5], 10, 64)
		if err != nil || bytes < 0 {
			return 0, refused
		}
		read = true
		if !strings.HasPrefix(fields[0], "lo") {
			total += bytes
		}
	}
	if !read {
		return 0, refused
	}
	return total, nil
}

// value: how `ioreg` names the bytes a disk driver of a Mac wrote.
const written = `"Bytes (Write)"=`

// invariant: what the disks of a Mac wrote is read from the statistics `ioreg` prints of each disk driver: its bytes
// written, summed over the drivers. A listing with no such count, or a count that is no number, is not read.
func Ioreg(said string) (int64, error) {
	refused := errors.New("the machine did not say what its disks wrote")
	var total int64
	parts := strings.Split(said, written)
	if len(parts) < 2 {
		return 0, refused
	}
	for _, part := range parts[1:] {
		end := strings.IndexFunc(part, func(r rune) bool { return r < '0' || r > '9' })
		if end < 0 {
			end = len(part)
		}
		if end < 1 {
			return 0, refused
		}
		bytes, err := strconv.ParseInt(part[:end], 10, 64)
		if err != nil {
			return 0, refused
		}
		total += bytes
	}
	return total, nil
}

// invariant: a rate is what a count moved between two readings in a row, per second, in megabytes of a million bytes
// to a tenth. With no time between the two, or a count that went back, as after a restart, there is no rate, never a
// zero nor a negative one.
func Rate(before, after, seconds int64) (float64, bool) {
	if seconds < 1 || after < before {
		return 0, false
	}
	return math.Round(float64(after-before)/float64(seconds)/1e5) / 10, true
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

// value: what a Mac is asked of its memory, in one run of `sysctl -n`: all of it in bytes, the size of a page, then the
// pages it could hand a program: free, speculative, backed by a file and purgeable.
var MacMemory = []string{"hw.memsize", "hw.pagesize", "vm.page_free_count", "vm.page_speculative_count", "vm.page_pageable_external_count", "vm.page_purgeable_count"}

// invariant: the memory a Mac uses is all of it less the pages it could hand a program, each value a line in the order
// of MacMemory. A value that is not a whole number, a whole or a page of zero, or more to hand than the whole, is not
// read.
func Paged(said string) (Size, error) {
	refused := errors.New("the machine did not say its memory")
	lines := strings.Fields(said)
	if len(lines) != len(MacMemory) {
		return Size{}, refused
	}
	values := make([]int64, len(lines))
	for i, line := range lines {
		value, err := strconv.ParseInt(line, 10, 64)
		if err != nil || value < 0 {
			return Size{}, refused
		}
		values[i] = value
	}
	total, page := values[0], values[1]
	available := (values[2] + values[3] + values[4] + values[5]) * page
	if total < 1 || page < 1 || available > total {
		return Size{}, refused
	}
	return Size{Used: total - available, Total: total}, nil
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
