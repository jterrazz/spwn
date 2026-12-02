package channel

import (
	"fmt"
	"slices"
	"strings"

	"spwn.sh/core/kernel/schema"
)

// value: what the owner reads of a link, named by the other computer: the link refused and why, or each channel off
// with the first place its two descriptions differ, then that everything else works. A description the other build
// has not sent yet leaves its channel said off with no place.
func Sentence(peer string, here, there Hello, v Verdict, mine, theirs map[string]Description) string {
	builds := fmt.Sprintf("Spwn %s there, %s here", there.Build, here.Build)
	switch v.Refused {
	case "":
	case "spwn", "link":
		return fmt.Sprintf("%s: the link is refused: the two builds do not say hello the same way (%s); nothing passes until both run the same build.", peer, builds)
	default:
		return fmt.Sprintf("%s: the link is refused: %s differs between these two Macs (%s); nothing passes until both run the same %s.", peer, titled(v.Refused), place(v.Of(v.Refused), mine, theirs), titled(v.Refused))
	}
	var off, with []string
	var places []string
	for _, s := range v.Channels {
		switch s.State {
		case On:
		case NeedsOff:
			with = append(with, titled(s.Channel))
		default:
			off = append(off, titled(s.Channel))
			places = append(places, place(s, mine, theirs))
		}
	}
	if len(off) == 0 && len(with) == 0 {
		return peer + ": everything works between these two Macs."
	}
	if len(off) > 1 {
		for i := range places {
			places[i] = off[i] + ": " + places[i]
		}
	}
	said := fmt.Sprintf("%s: %s off between these two Macs (%s)", peer, are(off), strings.Join(places, "; "))
	if len(with) > 0 {
		them := "it"
		if len(off) > 1 {
			them = "them"
		}
		said += fmt.Sprintf(", and %s off with %s", are(with), them)
	}
	return said + "; everything else works."
}

func (b Build) String() string {
	if b.Commit == "" {
		return b.Version
	}
	return b.Version + " (" + b.Commit + ")"
}

func titled(channel string) string {
	if channel == "" {
		return channel
	}
	return strings.ToUpper(channel[:1]) + channel[1:]
}

func are(names []string) string {
	switch len(names) {
	case 1:
		return names[0] + " is"
	default:
		return strings.Join(names[:len(names)-1], ", ") + " and " + names[len(names)-1] + " are"
	}
}

// invariant: the place a channel differs is said of what each side holds: a field said to be there is in the other
// build's description and not in this one, and the reverse for here.
func place(s Status, mine, theirs map[string]Description) string {
	switch s.State {
	case AbsentThere:
		return "it is not in that build"
	case AbsentHere:
		return "it is not in this build"
	case Tripped:
		return "a message of it was not the document its mark promised"
	}
	here, held := mine[s.Channel]
	other, holds := theirs[s.Channel]
	if !held || !holds {
		return "its description there is not read yet"
	}
	if said := differs(here, other); said != "" {
		return said
	}
	return "its two descriptions are the same, and its marks differ"
}

func differs(here, there Description) string {
	if !slices.Equal(here.Needs, there.Needs) {
		return fmt.Sprintf("it needs %s there, %s here", listed(there.Needs), listed(here.Needs))
	}
	if here.Guard != there.Guard {
		return fmt.Sprintf("it guards the link %s, not %s", side(there.Guard), side(here.Guard))
	}
	names := []string{}
	for _, c := range append(slices.Clone(here.Calls), there.Calls...) {
		if !slices.Contains(names, c.Name) {
			names = append(names, c.Name)
		}
	}
	slices.Sort(names)
	for _, name := range names {
		a := slices.IndexFunc(here.Calls, func(c Call) bool { return c.Name == name })
		b := slices.IndexFunc(there.Calls, func(c Call) bool { return c.Name == name })
		switch {
		case a < 0:
			return fmt.Sprintf("`%s` is there, not here", name)
		case b < 0:
			return fmt.Sprintf("`%s` is here, not there", name)
		}
		if said := called(here.Calls[a], there.Calls[b]); said != "" {
			return said
		}
	}
	return ""
}

func side(there bool) string {
	if there {
		return "there"
	}
	return "here"
}

func listed(names []string) string {
	if len(names) == 0 {
		return "nothing"
	}
	return "`" + strings.Join(names, "`, `") + "`"
}

func called(here, there Call) string {
	for _, code := range there.Fails {
		if !slices.Contains(here.Fails, code) {
			return fmt.Sprintf("`%s` fails with `%s` there, not here", here.Name, code)
		}
	}
	for _, code := range here.Fails {
		if !slices.Contains(there.Fails, code) {
			return fmt.Sprintf("`%s` fails with `%s` here, not there", here.Name, code)
		}
	}
	if here.Confirms != there.Confirms {
		return fmt.Sprintf("`%s` asks before it runs %s, not %s", here.Name, side(there.Confirms), side(here.Confirms))
	}
	if here.Watches != there.Watches {
		return fmt.Sprintf("`%s` answers at each change %s, not %s", here.Name, side(there.Watches), side(here.Watches))
	}
	for _, document := range []struct {
		verb         string
		here, theirs schema.Shape
	}{{"reads", here.Reads, there.Reads}, {"answers", here.Answers, there.Answers}} {
		if changes := schema.Diff(document.here, document.theirs); len(changes) > 0 {
			return phrased(here.Name, document.verb, changes[0])
		}
	}
	return ""
}

// invariant: a change is diffed from here to there, so what is added is there and what is removed is here.
func phrased(name, verb string, c schema.Change) string {
	at := "`" + c.Path + "`"
	if c.Path == "" {
		at = "a document"
	}
	switch c.What {
	case schema.KeyAdded:
		return fmt.Sprintf("`%s` %s %s there, not here", name, verb, at)
	case schema.KeyRemoved:
		return fmt.Sprintf("`%s` %s %s here, not there", name, verb, at)
	case schema.FormChanged:
		return fmt.Sprintf("`%s` %s %s as %s there, as %s here", name, verb, at, c.Is, c.Was)
	case schema.WordAdded:
		return fmt.Sprintf("`%s` %s %s with the word `%s` there, not here", name, verb, at, c.Is)
	case schema.WordRemoved:
		return fmt.Sprintf("`%s` %s %s with the word `%s` here, not there", name, verb, at, c.Was)
	case schema.VariantAdded:
		return fmt.Sprintf("`%s` %s %s as the variant `%s` there, not here", name, verb, at, c.Is)
	case schema.VariantRemoved:
		return fmt.Sprintf("`%s` %s %s as the variant `%s` here, not there", name, verb, at, c.Was)
	case schema.MadeRequired:
		return fmt.Sprintf("`%s` %s %s always there, and sometimes here", name, verb, at)
	case schema.MadeOptional:
		return fmt.Sprintf("`%s` %s %s always here, and sometimes there", name, verb, at)
	}
	return fmt.Sprintf("`%s` %s %s otherwise there: %s", name, verb, at, c.Says())
}
