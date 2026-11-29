package domain

import (
	"errors"
	"math"
	"strconv"
	"strings"
)

// value: how many samples in a row a machine must be over the limit to be said overloaded.
const Streak = 3

// invariant: how busy a machine is, is read from what it prints: the first number of its load, and the count of its
// processors. It is the share of the processors the load keeps busy, in whole percent.
func Busy(load, processors string) (int, error) {
	fields := strings.Fields(load)
	if len(fields) == 0 {
		return 0, errors.New("the machine did not say its load")
	}
	running, errLoad := strconv.ParseFloat(fields[0], 64)
	count, errCount := strconv.Atoi(strings.TrimSpace(processors))
	if errLoad != nil || errCount != nil || running < 0 || count < 1 {
		return 0, errors.New("the machine did not say its load and its processors")
	}
	return int(math.Round(running * 100 / float64(count))), nil
}

// invariant: a sample is due when the last one is at least as old as the time between two samples; both moments are
// seconds, and the first sample is always due.
func Due(last, now int64, every int) bool {
	return now-last >= int64(every)
}

// invariant: over the samples kept, the oldest first: the last, the highest, and the mean in whole percent. With no
// sample, all three are zero.
func Summary(busy []int) (now, peak, mean int) {
	if len(busy) == 0 {
		return 0, 0, 0
	}
	sum := 0
	for _, percent := range busy {
		peak = max(peak, percent)
		sum += percent
	}
	return busy[len(busy)-1], peak, int(math.Round(float64(sum) / float64(len(busy))))
}

// invariant: a machine is overloaded when each of its last samples, as many as the streak, is over the limit; with
// fewer samples than the streak it is not.
func Overloaded(busy []int, limit int) bool {
	if len(busy) < Streak {
		return false
	}
	for _, percent := range busy[len(busy)-Streak:] {
		if percent <= limit {
			return false
		}
	}
	return true
}
