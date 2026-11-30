package domain

import (
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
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

// invariant: every machine that is there is counted, in the order it was listed, a machine that needs nothing too,
// with what this Mac read of it alone: a machine another Mac reported under the same name is that Mac's.
func Counted(machines []string, needs []contract.Need) []contract.Count {
	counts := make([]contract.Count, len(machines))
	for i, machine := range machines {
		counts[i] = contract.Count{Machine: machine, Needs: len(slices.DeleteFunc(slices.Clone(needs), func(need contract.Need) bool {
			return need.From != extension.ThisMac || need.Machine != machine
		}))}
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

// invariant: a machine is addressed `<mac>/<machine>` on another Mac and by its name alone on this one; This Mac
// names itself.
func Address(address string) (mac, machine string) {
	if before, after, far := strings.Cut(address, "/"); far {
		return before, after
	}
	return extension.ThisMac, address
}

// invariant: the needs of one machine are the ones the Mac its address names read of it, and no other.
func On(needs []contract.Need, mac, machine string) []contract.Need {
	return slices.DeleteFunc(slices.Clone(needs), func(need contract.Need) bool { return need.From != mac || need.Machine != machine })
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
// is about "This Mac", about the reporter by this Mac's name of it, or about no machine is about the reporter itself,
// its tone is `bad` or else `warn`, its words keep no control character and no line of their own, and it never
// carries a call, so nothing of it can run on this Mac whatever the reporter put in its place. Its machine is
// addressed by the reporter and its name, so a name another Mac has too, this one's included, is the reporter's own;
// a machine that is no machine's name (a "This Mac" in another case or other letters, a name in capitals or in
// letters that only look alike) or that is another Mac's name is outside the reporter's scope, and the need is
// dropped: false.
func Reported(mac string, others []string, need contract.Need) (contract.Need, bool) {
	machine := need.Machine
	switch {
	case machine == "" || machine == extension.ThisMac || machine == mac:
		machine = mac
	case !machined.MatchString(machine) || slices.Contains(others, machine):
		return contract.Need{}, false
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
	}), true
}

// value: the name of a machine, as a machine is named.
var machined = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

// invariant: what another Mac said of a machine outside its scope is dropped and counted, in one need of that Mac
// that names none of what it said and carries no call, so the count is seen and nothing it named reaches this Mac.
func Dropped(mac string, count int) contract.Need {
	needs := "needs"
	if count == 1 {
		needs = "need"
	}
	return Identified(contract.Need{
		From:    mac,
		Machine: mac,
		Check:   "reported",
		Tone:    Warn,
		Says:    fmt.Sprintf("%s reported %d %s about a machine that is not its own, and they are not listed", mac, count, needs),
		Repair:  "look at what runs on " + mac + ": Spwn reports the needs of its own machines alone",
	})
}

// value: the check of what a device tried through the link.
const Link = "link"

// invariant: a device that tried what is not its own is one `bad` need of this Mac, said by the name this Mac's book
// gives its key and the count of its frames. It names no call, no command and no path of what the device sent, and
// carries no call, so nothing the device chose reaches the list and nothing of it runs. Its words change with the
// count, so a need cleared is listed again at the next frame.
func Tried(device, frames string) contract.Need {
	times := frames + " times"
	if frames == "1" {
		times = "once"
	}
	need := Found(extension.ThisMac, Link, device+" tried "+times+" to reach what this Mac answers to itself alone, and nothing it sent ran", "if "+device+" is not a Mac of yours, forget it at this Mac: it reaches nothing from then on")
	need.Tone = Bad
	return need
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
