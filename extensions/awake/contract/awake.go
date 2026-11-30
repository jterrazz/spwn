package contract

import (
	"strconv"

	"spwn.sh/core/extension"
)

// invariant: a length of seconds is said in hours and minutes, the hours first and none of a count of zero: "30 min",
// "4 h", "3 h 12 min". A part of a minute is not said.
func Say(seconds int) string {
	hours, minutes := seconds/3600, seconds%3600/60
	switch {
	case hours == 0:
		return strconv.Itoa(minutes) + " min"
	case minutes == 0:
		return strconv.Itoa(hours) + " h"
	}
	return strconv.Itoa(hours) + " h " + strconv.Itoa(minutes) + " min"
}

// value: whether a Mac is kept from sleeping, and how it is powered, as it was read: whether it has a battery, its
// charge in percent, none without one, and whether it draws from it now.
type Awake struct {
	Machine   string `json:"machine"`
	Battery   bool   `json:"battery"`
	Percent   int    `json:"percent"`
	OnBattery bool   `json:"on-battery"`
	Kept      *Kept  `json:"kept"`
}

// value: a keep-awake that holds: the term it was asked for and what is left of it, in seconds, whether it stays
// once the Mac is unplugged, and whether it stays with the lid closed.
type Kept struct {
	For     int  `json:"for"`
	Left    int  `json:"left"`
	Battery bool `json:"battery"`
	Lid     bool `json:"lid"`
}

type NoInput struct{}

type KeepInput struct {
	For     string `json:"for" call:"words" help:"how long, from 1m to 24h, as 30m or 4h, or until an hour of the Mac's day, as until 18:00"`
	Lid     string `json:"lid" call:"switch" help:"stay awake with the lid closed"`
	Battery string `json:"battery" call:"switch" help:"stay awake on battery"`
}

var Show = extension.Declaration[NoInput, Awake]{
	Name:    "awake.show",
	Summary: "Say whether a Mac is kept from sleeping, until when, and how it is powered.",
	Example: "awake show this-mac",
	Errors:  []extension.Mode{FollowsItsMac, NotAMac, Unreadable},
}

var Keep = extension.Declaration[KeepInput, Awake]{
	Name:    "awake.keep",
	Summary: "Keep a Mac from sleeping when idle, for a term from one minute to a day.",
	Example: "awake keep this-mac 4h",
	Errors:  []extension.Mode{FollowsItsMac, OutOfBounds, LidRefused, LidNotHeld, NoBattery, Unplugged, BatteryLow, NotAMac, Unreadable},
}

var Off = extension.Declaration[NoInput, Awake]{
	Name:    "awake.off",
	Summary: "End the keep-awake of a Mac now, so it sleeps as it is set to.",
	Example: "awake off this-mac",
	Errors:  []extension.Mode{FollowsItsMac, NotKept, NotAMac, Unreadable},
}

var (
	OutOfBounds = extension.Mode{
		Code:   "awake.out-of-bounds",
		Type:   extension.Refused,
		When:   "the term is not a length from 1 minute to 24 hours",
		Repair: "ask a term such as 30m, 4h or 24h",
	}
	LidRefused = extension.Mode{
		Code:   "awake.lid-refused",
		Type:   extension.Refused,
		When:   "holding the lid closed runs `pmset` as root, and the one port of root did not give the rights, in the words that follow, so nothing ran: a keep-awake that held without the lid still holds, and one that held the lid was let go before the ask, as the sentence says",
		Repair: "ask it again and give the rights when Spwn asks for them, or ask the keep-awake without --lid",
	}
	LidNotHeld = extension.Mode{
		Code:   "awake.lid-not-held",
		Type:   extension.Failed,
		When:   "the rights were given, and the Mac still did not let its lid close without sleep, so nothing holds it",
		Repair: "ask the keep-awake without --lid, and keep the lid open",
	}
	NoBattery = extension.Mode{
		Code:   "awake.no-battery",
		Type:   extension.Refused,
		When:   "the Mac has no battery, so it cannot be kept awake on one",
		Repair: "ask the keep-awake without --battery",
	}
	Unplugged = extension.Mode{
		Code:   "awake.unplugged",
		Type:   extension.Refused,
		When:   "the Mac draws from its battery, and unplugging ends a keep-awake not asked to stay on battery",
		Repair: "plug the Mac in, or ask it with --battery",
	}
	BatteryLow = extension.Mode{
		Code:   "awake.battery-low",
		Type:   extension.Refused,
		When:   "the Mac draws from a battery at 20 % or less, which ends every keep-awake",
		Repair: "plug the Mac in, then ask it again",
	}
	NotKept = extension.Mode{
		Code:   "awake.not-kept",
		Type:   extension.Refused,
		When:   "no keep-awake holds the Mac",
		Repair: "nothing to do: `awake show <machine>` says it sleeps normally",
	}
	NotAMac = extension.Mode{
		Code:   "awake.not-a-mac",
		Type:   extension.Refused,
		When:   "the machine has no power manager of a Mac: a machine that is no Mac sleeps and wakes with the Mac it runs on",
		Repair: "keep the Mac it runs on awake: `awake keep <mac> <term>`",
	}
	FollowsItsMac = extension.Mode{
		Code:   "awake.follows-its-mac",
		Type:   extension.Refused,
		When:   "the machine is a virtual machine a Mac runs: it sleeps and wakes with that Mac, so a keep-awake of its own would hold nothing",
		Repair: "keep the Mac it runs on awake instead: `awake keep \"This Mac\" <term>`",
	}
	Unreadable = extension.Mode{
		Code:   "awake.unreadable",
		Type:   extension.Failed,
		When:   "the Mac did not say how it is powered, or what its clock says, as a Mac says it",
		Repair: "check that the Mac is running, then run it again",
	}
)
