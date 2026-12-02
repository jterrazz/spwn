package application

import (
	"time"

	"spwn.sh/core/machine/machinefile/contract"
)

// invariant: the hour of a nightly update is a time of day as HH:MM, from 00:00 to 23:59, and nothing else.
func hourOf(hour string) error {
	if _, err := time.Parse("15:04", hour); err != nil || len(hour) != len("15:04") {
		return contract.BadNightly.Of(hour)
	}
	return nil
}

// value: the last time the hour came, at or before `at`, in the time zone of `at`.
func lastNight(hour string, at time.Time) time.Time {
	parsed, _ := time.Parse("15:04", hour)
	night := time.Date(at.Year(), at.Month(), at.Day(), parsed.Hour(), parsed.Minute(), 0, 0, at.Location())
	if night.After(at) {
		night = night.AddDate(0, 0, -1)
	}
	return night
}

// invariant: a night is taken once. The first time a machine's hour is read, at any time of the day, the night that
// last came is taken as passed, so setting the hour runs nothing; from then on, each time the hour comes again it is
// taken, and nights missed while the engine was not running are taken as one, at the first beat after it runs again.
func due(hour string, last contract.Night, found bool, at time.Time) (night time.Time, taken, seen bool) {
	night = lastNight(hour, at)
	if !found || last.Hour != hour {
		return night, false, true
	}
	before, err := time.Parse(time.RFC3339, last.At)
	if err != nil {
		return night, false, true
	}
	if night.After(before) {
		return night, true, true
	}
	return night, false, false
}
