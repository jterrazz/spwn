package channel

import (
	"slices"
)

// value: what one channel is on one link.
type State string

const (
	On State = "on"
	// value: its two marks differ.
	Differs State = "differs"
	// value: it is the same on both sides, and it needs a channel that is off.
	NeedsOff State = "needs"
	// value: the other build has no such channel.
	AbsentThere State = "absent-there"
	// value: this build has no such channel.
	AbsentHere State = "absent-here"
	// value: a message its mark promised was refused by the strict reading: the mark lied.
	Tripped State = "tripped"
)

type Status struct {
	Channel string
	State   State
	// value: for a channel off since it needs another, the channel it needs that is off.
	Because string
}

// value: what two hellos make of a link: refused whole, by what refused it, or open with each channel's state.
type Verdict struct {
	// value: "", or what refuses the link: `spwn` (the hellos' formats), `link` (the hello's own mark), or a guard.
	Refused  string
	Channels []Status
	needs    map[string][]string
	guards   []string
}

func (v Verdict) Open() bool { return v.Refused == "" }

// invariant: a call passes only on a link that is open, on a channel that is on.
func (v Verdict) On(channel string) bool {
	if !v.Open() {
		return false
	}
	at := slices.IndexFunc(v.Channels, func(s Status) bool { return s.Channel == channel })
	return at >= 0 && v.Channels[at].State == On
}

func (v Verdict) Of(channel string) Status {
	at := slices.IndexFunc(v.Channels, func(s Status) bool { return s.Channel == channel })
	if at < 0 {
		return Status{Channel: channel, State: AbsentHere}
	}
	return v.Channels[at]
}

// invariant: a channel whose mark lied is off from its first refused message, with every channel that needs it, and
// a guard that lied refuses the link.
func (v Verdict) Trip(channel string) Verdict {
	tripped := v
	tripped.Channels = slices.Clone(v.Channels)
	for i := range tripped.Channels {
		if tripped.Channels[i].Channel == channel {
			tripped.Channels[i] = Status{Channel: channel, State: Tripped}
		}
	}
	if slices.Contains(v.guards, channel) && tripped.Refused == "" {
		tripped.Refused = channel
	}
	tripped.settle()
	return tripped
}

// value: the verdict as the other build reads the same link: what is absent here is absent there.
func (v Verdict) Mirrored() Verdict {
	mirrored := v
	mirrored.Channels = slices.Clone(v.Channels)
	for i, s := range mirrored.Channels {
		switch s.State {
		case AbsentHere:
			mirrored.Channels[i].State = AbsentThere
		case AbsentThere:
			mirrored.Channels[i].State = AbsentHere
		}
	}
	return mirrored
}

// invariant: two hellos are compared the same way from either side: a hello of another format or another link mark
// refuses the link; a guard either side names that differs, or that one side lacks, refuses it; any other channel is
// on when its two marks are equal, off when they differ or one side lacks it, and off with every channel that needs
// an off one, however far down. Nothing is guessed from a build: only the marks are read.
func Compare(here, there Hello) Verdict {
	v := Verdict{needs: map[string][]string{}}
	for _, needs := range []map[string][]string{here.Needs, there.Needs} {
		for channel, needed := range needs {
			for _, n := range needed {
				if !slices.Contains(v.needs[channel], n) {
					v.needs[channel] = append(v.needs[channel], n)
				}
			}
		}
	}
	for _, guard := range append(slices.Clone(here.Guards), there.Guards...) {
		if !slices.Contains(v.guards, guard) {
			v.guards = append(v.guards, guard)
		}
	}
	slices.Sort(v.guards)
	names := sorted(here.Channels)
	for _, name := range sorted(there.Channels) {
		if !slices.Contains(names, name) {
			names = append(names, name)
		}
	}
	slices.Sort(names)
	for _, name := range names {
		mine, held := here.Channels[name]
		theirs, holds := there.Channels[name]
		state := On
		switch {
		case !holds:
			state = AbsentThere
		case !held:
			state = AbsentHere
		case mine != theirs:
			state = Differs
		}
		v.Channels = append(v.Channels, Status{Channel: name, State: state})
	}
	switch {
	case here.Spwn != there.Spwn:
		v.Refused = "spwn"
	case here.Link != there.Link:
		v.Refused = "link"
	default:
		for _, guard := range v.guards {
			if v.Of(guard).State != On {
				v.Refused = guard
				break
			}
		}
	}
	v.settle()
	return v
}

func (v *Verdict) settle() {
	for changed := true; changed; {
		changed = false
		for i, s := range v.Channels {
			if s.State != On {
				continue
			}
			for _, needed := range slices.Sorted(slices.Values(v.needs[s.Channel])) {
				if v.Of(needed).State != On {
					v.Channels[i] = Status{Channel: s.Channel, State: NeedsOff, Because: needed}
					changed = true
					break
				}
			}
		}
	}
}
