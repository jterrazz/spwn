package application

import (
	"fmt"
	"regexp"
	"strconv"
	"time"

	"spwn.sh/core/kernel/failure"
	"spwn.sh/primitives/journal/contract"
)

// value: the form of a key of the journal: the time an act ended, fixed in width so that keys sort as time does,
// then its rank among the lines of that instant.
const keyed = "2006-01-02T15:04:05.000000000Z"

// value: the key a line is kept under.
func Key(at time.Time, rank uint64) string {
	return at.UTC().Format(keyed) + "/" + fmt.Sprintf("%06d", rank%1000000)
}

// invariant: a line is made of the call's declared name and the code of what refused it, and of nothing the call was
// handed: neither its input nor the sentence of its failure, which may quote it. An act that waits for the word is
// no act yet and keeps no line.
func Of(at time.Time, name string, err error) (contract.Line, bool) {
	line := contract.Line{At: at.UTC().Format(time.RFC3339Nano), Call: name, Outcome: contract.Done}
	if err == nil {
		return line, true
	}
	ended := failure.From(err)
	switch ended.Mode.Type {
	case failure.NeedsConfirmation:
		return contract.Line{}, false
	case failure.Refused, failure.NotFound:
		line.Outcome = contract.RefusedThen
	default:
		line.Outcome = contract.FailedThen
	}
	line.Failure = string(ended.Mode.Code)
	return line, true
}

var since = regexp.MustCompile(`^([1-9][0-9]{0,5})([mhd])$`)

// value: the oldest instant a read reaches, for how far back it was asked; the zero time when it was not asked.
func Since(now time.Time, asked string) (time.Time, error) {
	if asked == "" {
		return time.Time{}, nil
	}
	parts := since.FindStringSubmatch(asked)
	if parts == nil {
		return time.Time{}, contract.BadSince.Of(asked)
	}
	count, _ := strconv.Atoi(parts[1])
	unit := map[string]time.Duration{"m": time.Minute, "h": time.Hour, "d": 24 * time.Hour}[parts[2]]
	return now.Add(-time.Duration(count) * unit), nil
}

// invariant: the journal never holds more than `Keeps` lines nor one older than `Days`: of the keys it holds, the
// oldest first, this answers the ones to forget.
func Forgotten(now time.Time, keys []string) []string {
	horizon := now.UTC().Add(-contract.Days * 24 * time.Hour).Format(keyed)
	var forgotten []string
	for i, key := range keys {
		if len(keys)-i > contract.Keeps || key < horizon {
			forgotten = append(forgotten, key)
		}
	}
	return forgotten
}
