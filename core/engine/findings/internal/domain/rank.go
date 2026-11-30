package domain

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"slices"
	"strings"
	"unicode"

	"spwn.sh/core/engine/findings/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/failure"
)

const (
	Bad  = "bad"
	Warn = "warn"
)

// invariant: what stops a part of the work ranks first, then what was found, then a check that could not be read,
// since a found need carries a repair the owner can make now; then what this Mac read before what another Mac
// reported, each Mac followed by its own machines; within each, the needs keep the order of the machines, then of the
// checks, as they were given.
func Ranked(needs []contract.Need) []contract.Need {
	ranked := slices.Clone(needs)
	slices.SortStableFunc(ranked, func(a, b contract.Need) int {
		return cmp.Or(cmp.Compare(toned(a), toned(b)), cmp.Compare(read(a), read(b)), cmp.Compare(far(a), far(b)))
	})
	return ranked
}

func toned(need contract.Need) int {
	if need.Tone == Bad {
		return 0
	}
	return 1
}

func read(need contract.Need) int {
	if need.Unread {
		return 1
	}
	return 0
}

func far(need contract.Need) int {
	if need.From == extension.ThisMac {
		return 0
	}
	return 1
}

// invariant: every machine that is there is counted, in the order it was listed, a machine that needs nothing too.
func Counted(machines []string, needs []contract.Need) []contract.Count {
	counts := make([]contract.Count, len(machines))
	for i, machine := range machines {
		counts[i] = contract.Count{Machine: machine, Needs: len(slices.DeleteFunc(slices.Clone(needs), func(need contract.Need) bool { return need.Machine != machine }))}
	}
	return counts
}

// invariant: a need is known by the same id while it says the same thing about the same machine, read on the same
// Mac by the same check: the id is drawn from those four alone.
func Identified(need contract.Need) contract.Need {
	sum := sha256.Sum256([]byte(strings.Join([]string{need.From, need.Machine, need.Check, need.Says}, "\x00")))
	need.ID = hex.EncodeToString(sum[:4])
	return need
}

// invariant: what a check found on this Mac or one of its machines is a need read here, of the tone `warn`: a check
// says what is wrong and its repair in words, and carries no call.
func Found(machine, check, says, repair string) contract.Need {
	return Identified(contract.Need{From: extension.ThisMac, Machine: machine, Check: check, Tone: Warn, Says: says, Repair: repair})
}

// invariant: a check that cannot be read is itself a need of its machine: it never fails the list, and never hides
// what the other checks found.
func Unread(machine, check string, cause error) contract.Need {
	return Identified(contract.Need{
		From:    extension.ThisMac,
		Machine: machine,
		Check:   check,
		Tone:    Warn,
		Says:    "this check could not be read: " + failure.From(cause).Mode.When,
		Repair:  "list what needs you again, and report the check if it stays unread",
		Unread:  true,
	})
}

// invariant: what another Mac could not be asked is a need of that Mac, never a silence: the needs it holds are not
// known, and the list says so.
func Unasked(mac string, cause error) contract.Need {
	return Identified(contract.Need{
		From:    mac,
		Machine: mac,
		Check:   "reported",
		Tone:    Warn,
		Says:    "what " + mac + " needs could not be read: " + failure.From(cause).Mode.When,
		Repair:  "list what needs you again once " + mac + " answers",
		Unread:  true,
	})
}

// invariant: a need another Mac reported is that Mac's, whatever it claims: it is read from that Mac, a need it says
// is about "This Mac" or about no machine is about the reporter itself, its tone is `bad` or else `warn`, its words
// keep no control character and no line of their own, and it never carries a call, so nothing of it can run on this
// Mac whatever the reporter put in its place.
func Reported(mac string, need contract.Need) contract.Need {
	machine := plain(need.Machine)
	if machine == "" || machine == extension.ThisMac {
		machine = mac
	}
	tone := Warn
	if need.Tone == Bad {
		tone = Bad
	}
	return Identified(contract.Need{
		From:    mac,
		Machine: machine,
		Check:   plain(need.Check),
		Tone:    tone,
		Says:    plain(need.Says),
		Repair:  plain(need.Repair),
		Unread:  need.Unread,
	})
}

// invariant: a word another Mac gave is said as one line of printable letters: every control character, the escape
// that opens a terminal sequence and every line break included, becomes one space, and the spaces at its ends go.
func plain(said string) string {
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		if !unicode.IsPrint(r) {
			return ' '
		}
		return r
	}, said))
}

// value: the calls a need may carry, a closed list: the one call the needs brick knows to fix a need on this Mac.
// Any other call is refused, whatever gives it.
var Fixes = []string{"permissions.ask"}

// invariant: a need is fixed by a call only when this Mac read it and its call is one of the closed list; anything
// else is refused before anything runs.
func Runnable(need contract.Need) error {
	switch {
	case need.From != extension.ThisMac:
		return contract.Far.Of(need.ID + ": read on " + need.From)
	case need.Fix == nil || !slices.Contains(Fixes, need.Fix.Call):
		return contract.ByHand.Of(need.ID + ": " + need.Repair)
	}
	return nil
}
