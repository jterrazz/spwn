package domain

import (
	"errors"
	"regexp"
	"strconv"
	"strings"
)

const (
	// value: the shortest and the longest term, in minutes.
	Shortest = 1
	Longest  = 24 * 60
	// value: the charge at or under which a Mac on its battery ends every keep-awake and starts none.
	BatteryEnds = 20
)

var ErrOutOfBounds = errors.New("not a length from 1 minute to 24 hours")

var (
	length = regexp.MustCompile(`^(?:(\d+)h)?(?:(\d+)m)?$`)
	hour   = regexp.MustCompile(`^until ([01]?\d|2[0-3]):([0-5]\d)$`)
)

// value: a term as it was asked: a length in seconds, or the hour and the minute of the Mac's own day it ends at.
type Asked struct {
	Seconds      int
	Until        bool
	Hour, Minute int
}

// value: the seconds of a day and of a minute.
const (
	day    = 24 * 60 * 60
	minute = 60
)

// invariant: a term is hours and minutes, as 30m, 4h or 1h30m, from 1 minute to 24 hours; or `until 18:00`, an hour
// of the Mac's own day, from 00:00 to 23:59. Anything else is out of bounds before anything is read.
func Ask(words string) (Asked, error) {
	words = strings.TrimSpace(words)
	if at := hour.FindStringSubmatch(words); at != nil {
		h, _ := strconv.Atoi(at[1])
		m, _ := strconv.Atoi(at[2])
		return Asked{Until: true, Hour: h, Minute: m}, nil
	}
	parts := length.FindStringSubmatch(words)
	if parts == nil || parts[1] == "" && parts[2] == "" {
		return Asked{}, ErrOutOfBounds
	}
	hours, _ := strconv.Atoi("0" + parts[1])
	minutes, _ := strconv.Atoi("0" + parts[2])
	total := hours*60 + minutes
	if total < Shortest || total > Longest {
		return Asked{}, ErrOutOfBounds
	}
	return Asked{Seconds: total * minute}, nil
}

// invariant: a length is its own term, in seconds; an hour ends at its next coming on the Mac's clock, given as the
// seconds past midnight of the Mac's own day: later the same day when it is still to come, the next day when it has
// passed or is now, so the term is never more than a day; one less than a minute away is out of bounds.
func (a Asked) Term(secondOfDay int) (int, error) {
	if !a.Until {
		return a.Seconds, nil
	}
	term := ((a.Hour*60+a.Minute)*minute - secondOfDay + day) % day
	if term == 0 {
		term = day
	}
	if term < Shortest*minute {
		return 0, ErrOutOfBounds
	}
	return term, nil
}

// value: how a Mac is powered, as its power manager said it.
type Power struct {
	Battery   bool
	Percent   int
	OnBattery bool
}

var charge = regexp.MustCompile(`(?m)^ -InternalBattery-\d+ \(id=\d+\)\t(\d+)%;`)

// invariant: the source is the first line, `Now drawing from '<source>'`; a battery is a line of its own that says its
// charge. Anything else is no reading.
func Read(output string) (Power, error) {
	first, rest, _ := strings.Cut(output, "\n")
	source, said := strings.CutPrefix(first, "Now drawing from '")
	if !said || !strings.HasSuffix(source, "'") {
		return Power{}, errors.New("the power manager named no source")
	}
	power := Power{OnBattery: strings.TrimSuffix(source, "'") == "Battery Power"}
	if found := charge.FindStringSubmatch(rest); found != nil {
		power.Battery = true
		power.Percent, _ = strconv.Atoi(found[1])
	}
	if power.OnBattery && !power.Battery {
		return Power{}, errors.New("the power manager said it draws from a battery it did not name")
	}
	return power, nil
}

// value: why a keep-awake may not start, or must end, on a Mac powered so: none when it holds.
type Why string

const (
	Holds      Why = ""
	NoBattery  Why = "no-battery"
	Unplugged  Why = "unplugged"
	BatteryLow Why = "battery-low"
)

// invariant: a keep-awake that stays on battery needs a battery; on battery, one not asked to stay there does not
// hold, and none holds at 20 % or less. The same rule refuses a start and ends one that holds.
func Judge(p Power, battery bool) Why {
	switch {
	case battery && !p.Battery:
		return NoBattery
	case p.OnBattery && !battery:
		return Unplugged
	case p.OnBattery && p.Percent <= BatteryEnds:
		return BatteryLow
	}
	return Holds
}
