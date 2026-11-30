package domain

import (
	"math"
	"strconv"
)

// value: what a beat read of a server: when, in seconds since 1970, and whether it was up, its machine answering and
// its check, when it has one, healthy.
type Mark struct {
	At int64 `json:"at"`
	Up bool  `json:"up"`
}

// value: how far back the uptime of a server is told, in days, and how many times it went down are kept: each one a
// mark down and a mark up, after the first mark, which starts the record.
const (
	UptimeDays      = 30
	UptimeIncidents = 20
	MarksKept       = 2*UptimeIncidents + 1
	day             = 24 * 60 * 60
)

// invariant: the first mark starts the record; after it, only a mark that changes what the last one said is written:
// up while up, or down while down, changes nothing.
func Changes(marks []Mark, mark Mark) bool {
	return len(marks) == 0 || marks[len(marks)-1].Up != mark.Up
}

// value: how long a server stayed up: since when it is recorded, the share of the last thirty days it was up as a
// percent with two decimals, and how many times it went down in them.
type Uptime struct {
	Since        int64
	Availability string
	Incidents    int
}

// invariant: the uptime is told up to the last time a beat read the server, over the thirty days before it, from the
// first mark kept at the earliest; a record with no mark tells nothing. The percent is cut to two decimals, never
// rounded up, so a minute down never reads 100.00.
func Told(marks []Mark, last int64) (Uptime, bool) {
	if len(marks) == 0 || last < marks[0].At {
		return Uptime{}, false
	}
	start := max(last-UptimeDays*day, marks[0].At)
	told := Uptime{Since: marks[0].At}
	var down int64
	for i, mark := range marks {
		end := last
		if i+1 < len(marks) {
			end = marks[i+1].At
		}
		if from := max(mark.At, start); !mark.Up && end > from {
			down += end - from
		}
		if !mark.Up && mark.At >= start {
			told.Incidents++
		}
	}
	up := 100.0
	if recorded := last - start; recorded > 0 {
		up = math.Max(0, math.Floor(10000*(1-float64(down)/float64(recorded)))/100)
	}
	told.Availability = strconv.FormatFloat(up, 'f', 2, 64)
	return told, true
}
