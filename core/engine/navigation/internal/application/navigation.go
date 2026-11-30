package application

import (
	"context"
	"errors"
	"slices"

	"spwn.sh/core/engine/navigation/contract"
	"spwn.sh/core/engine/navigation/internal/domain"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/page"
)

// value: a page a part of the program gave, as the tree lists it and as it is read.
type Shown struct {
	ID    string
	Title string
	// value: the mark of its entry, the icon its part said.
	Icon string
	// value: its place among the pages of its space, from 1.
	Order int
	// value: the space of the part that gave it; empty for a part of the core, which is listed first.
	Space string
	// value: what reads the page for a machine under the span picked: the call of its part asked, then its presenter.
	// Nil for a page whose body is code, which reads its own call and has no document.
	Read func(ctx context.Context, machine, span string) (page.Document, error)
	// value: what reads the page over every machine of a scope: the read of one machine fanned out, then the
	// presenter of its rows. Nil for a page read one machine at a time.
	Every func(ctx context.Context, machines []string, scope, span string) (page.Document, error)
	// value: whether its part is on for a machine; nil for a part that is on everywhere.
	On func(ctx context.Context, machine string) bool
	// value: whether its part is an outline: its page is an entry of the tree of its space, and nothing reads it yet.
	Outline bool
	// value: the title of the group of its space that lists it, for a page of a space read once for the whole space
	// and never for a machine; empty for any other page.
	Group string
	// value: what reads the page of a space once: the call of its brick asked, then its presenter. Nil for the page of
	// a list its brick does not answer yet, which is an entry of its group and read by nothing.
	Whole func(ctx context.Context) (page.Document, error)
}

func (s Shown) on(ctx context.Context, machine string) bool {
	return s.On == nil || s.On(ctx, machine)
}

// value: whether the page is one of its space, listed in a group of its own and never under a machine.
func (s Shown) spaced() bool {
	return s.Group != ""
}

type Navigation struct {
	// invariant: the pages are listed as the parts gave them; none is known here by name.
	Pages []Shown
	// value: the names of the machines that are there; nil when no space gave any.
	Machines func(ctx context.Context) ([]string, error)
	// value: how many things one machine needs from its owner; nil when nothing counts them.
	Needs func(ctx context.Context, machine string) int
	// value: what reads the page of the place of one machine, the one its entry opens; nil when no space gives one.
	Place func(ctx context.Context, machine string) (page.Document, error)
}

// value: the space a page is listed in: its part's, or the Machine space for a part of the core.
func (s Shown) space() string {
	if s.Space == "" {
		return page.Machines
	}
	return s.Space
}

// value: the title of the group the pages of every machine are listed under, in the tree of each space.
const everyTitle = "Extensions"

// invariant: a page read over every machine, and the page of an outline, is an entry of the tree of its space, once,
// by its order, under its own group after the machines; it opens the page of its space, never a machine's.
func (n Navigation) every(tree *page.Navigation) {
	spaces := map[string]*[]page.Group{page.Machines: &tree.Machine, "agent": &tree.Agent, "os": &tree.OS}
	for _, space := range []string{page.Machines, "agent", "os"} {
		var entries []page.Entry
		for _, shown := range slices.SortedStableFunc(slices.Values(n.Pages), func(a, b Shown) int { return a.Order - b.Order }) {
			if (shown.Every != nil || shown.Outline) && !shown.spaced() && shown.space() == space {
				entries = append(entries, page.Entry{Label: shown.Title, Mark: shown.Icon, Page: domain.Fleet(space, shown.ID)})
			}
		}
		if len(entries) > 0 {
			*spaces[space] = append(*spaces[space], page.Group{Title: everyTitle, Entries: entries})
		}
	}
}

// invariant: a page of a space is an entry of the tree of its space, once, under the group its brick named, before
// the group Extensions; the groups come in the order of their first page, and the pages of a group by their order.
// It opens the page of its space, never a machine's.
func (n Navigation) spaced(tree *page.Navigation) {
	spaces := map[string]*[]page.Group{page.Machines: &tree.Machine, "agent": &tree.Agent, "os": &tree.OS}
	for _, shown := range slices.SortedStableFunc(slices.Values(n.Pages), func(a, b Shown) int { return a.Order - b.Order }) {
		if !shown.spaced() {
			continue
		}
		groups := spaces[shown.space()]
		at := slices.IndexFunc(*groups, func(group page.Group) bool { return group.Title == shown.Group })
		if at < 0 {
			*groups = append(*groups, page.Group{Title: shown.Group})
			at = len(*groups) - 1
		}
		(*groups)[at].Entries = append((*groups)[at].Entries, page.Entry{Label: shown.Title, Mark: shown.Icon, Page: domain.Fleet(shown.space(), shown.ID)})
	}
}

func (n Navigation) needs(ctx context.Context, machine string) int {
	if n.Needs == nil {
		return 0
	}
	return n.Needs(ctx, machine)
}

// value: the mark of the entry of a machine, and the words of its groups. The entry of a page says the icon of its page.
const (
	machineMark = "machine"
	fleetTitle  = "Machines"
)

// value: the groups of the tree of a machine, in their order: the pages of the core and of the Machine space under
// no title, then the ones of each other space under its own.
var grouped = []struct{ space, title string }{{"", ""}, {"machine", ""}, {"agent", "Agent"}, {"os", "OS"}}

func (n Navigation) machines(ctx context.Context) ([]string, error) {
	if n.Machines == nil {
		return nil, nil
	}
	return n.Machines(ctx)
}

// invariant: the pages of one space are listed by their order, and the ones of the core before the ones of the
// Machine space, whatever order the parts were given in. A page whose part is off on the machine is not listed there.
func (n Navigation) groups(ctx context.Context, machine string) []page.Group {
	var groups []page.Group
	for _, group := range grouped {
		var entries []page.Entry
		for _, shown := range slices.SortedStableFunc(slices.Values(n.Pages), func(a, b Shown) int { return a.Order - b.Order }) {
			if shown.Space == group.space && !shown.Outline && !shown.spaced() && shown.on(ctx, machine) {
				entries = append(entries, page.Entry{Label: shown.Title, Mark: shown.Icon, Page: domain.Named(machine, shown.ID)})
			}
		}
		switch {
		case len(entries) == 0:
		case group.title == "" && len(groups) > 0:
			groups[0].Entries = append(groups[0].Entries, entries...)
		default:
			groups = append(groups, page.Group{Title: group.title, Entries: entries})
		}
	}
	return groups
}

// invariant: the tree is built from what the parts gave and from the machines that are there, and it never fails on
// what could not be read: machines that were not listed are a group that says why. A machine that needs its owner
// says how many things beside its entry, urgent, and is an entry of the inbox, which opens its place.
func (n Navigation) Tree(ctx context.Context, _ contract.NoInput) (page.Navigation, error) {
	names, err := n.machines(ctx)
	if err != nil {
		unread := page.Navigation{Machine: []page.Group{{Title: fleetTitle, Unread: &page.Unread{Why: failure.From(err).Mode.When}}}}
		n.spaced(&unread)
		n.every(&unread)
		return unread, nil
	}
	tree := page.Navigation{Machine: []page.Group{{Title: fleetTitle}}, Inbox: &page.Inbox{}, Waiting: &page.Waiting{}}
	for _, machine := range names {
		entry := page.Entry{Label: machine, Mark: machineMark, Page: page.MachinePlace(machine)}
		if needs := n.needs(ctx, machine); needs > 0 {
			entry.Note = &page.Note{Amount: page.Quantity{Unit: page.Count, Value: float64(needs)}, Urgent: true}
			tree.Inbox.Needs = append(tree.Inbox.Needs, entry)
			tree.Waiting.Inbox += needs
		}
		tree.Machine[0].Entries = append(tree.Machine[0].Entries, entry)
		tree.Places = append(tree.Places, page.Place{Back: page.Back{Label: fleetTitle, Page: domain.First}, Entry: entry, Groups: n.groups(ctx, machine)})
	}
	n.spaced(&tree)
	n.every(&tree)
	if err := tree.Sound(); err != nil {
		return page.Navigation{}, contract.Unlisted.Because("the tree", err)
	}
	return tree, nil
}

// invariant: a page is listed when it can be read: a page of a space its brick answers, once; a page of blocks, once
// per machine that is there and where its part is on.
func (n Navigation) List(ctx context.Context, _ contract.NoInput) (contract.Pages, error) {
	names, err := n.machines(ctx)
	if err != nil {
		return contract.Pages{}, contract.Unread.Because("the machines", err)
	}
	listed := contract.Pages{Pages: []page.Listed{}}
	for _, shown := range n.Pages {
		if shown.Every != nil || shown.Whole != nil {
			listed.Pages = append(listed.Pages, page.Listed{Page: domain.Fleet(shown.space(), shown.ID), Title: shown.Title})
		}
	}
	for _, machine := range names {
		if n.Place != nil {
			listed.Pages = append(listed.Pages, page.Listed{Page: page.MachinePlace(machine), Title: machine})
		}
		for _, shown := range n.Pages {
			if shown.Read != nil && shown.on(ctx, machine) {
				listed.Pages = append(listed.Pages, page.Listed{Page: domain.Named(machine, shown.ID), Title: shown.Title})
			}
		}
	}
	return listed, nil
}

// invariant: a read of a page always answers a state. A name this build did not write, and a page whose body is
// code, are absent; a refusal of the part that was asked is the answer `unread`, with its code and its sentence; only
// a document that is not sound fails the call.
func (n Navigation) Page(ctx context.Context, in contract.Asked) (page.Read, error) {
	if space, id, fleet := domain.FleetParsed(in.Page); fleet {
		return n.fleet(ctx, space, id, in)
	}
	machine, id, known := domain.Parsed(in.Page)
	at := slices.IndexFunc(n.Pages, func(shown Shown) bool { return shown.ID == id })
	if !known || at < 0 || n.Pages[at].Read == nil {
		return page.Absent{}, nil
	}
	document, err := n.Pages[at].Read(ctx, machine, in.Span)
	return read(in.Page, document, err)
}

// invariant: a page of every machine is read over the scope asked: every machine there is where its part is on, or the
// one it names, and every machine when it names none of them. Machines that could not be listed are the answer `unread`, with
// the code and the sentence of that refusal.
func (n Navigation) fleet(ctx context.Context, space, id string, in contract.Asked) (page.Read, error) {
	if whole := slices.IndexFunc(n.Pages, func(shown Shown) bool { return shown.ID == id && shown.space() == space && shown.Whole != nil }); whole >= 0 {
		document, err := n.Pages[whole].Whole(ctx)
		return read(in.Page, document, err)
	}
	at := slices.IndexFunc(n.Pages, func(shown Shown) bool { return shown.ID == id && shown.space() == space && shown.Every != nil })
	if at < 0 {
		return n.place(ctx, space, id, in.Page)
	}
	names, err := n.machines(ctx)
	if err != nil {
		refused := contract.Unread.Because("the machines", err)
		return page.Refusal{Marked: string(refused.Mode.Code), Why: refused.Mode.When}, nil
	}
	names = slices.DeleteFunc(names, func(machine string) bool { return !n.Pages[at].on(ctx, machine) })
	scope, scoped := page.Everywhere, names
	if slices.Contains(names, in.Scope) {
		scope, scoped = in.Scope, []string{in.Scope}
	}
	document, err := n.Pages[at].Every(ctx, scoped, scope, in.Span)
	return read(in.Page, document, err)
}

// invariant: the place of a machine is read under the name its entry opens, for a machine that is there alone; a page
// of every machine of the same id is read first. Machines that could not be listed are the answer `unread`, as for a
// page of every machine.
func (n Navigation) place(ctx context.Context, space, machine, name string) (page.Read, error) {
	if space != page.Machines || n.Place == nil {
		return page.Absent{}, nil
	}
	names, err := n.machines(ctx)
	if err != nil {
		refused := contract.Unread.Because("the machines", err)
		return page.Refusal{Marked: string(refused.Mode.Code), Why: refused.Mode.When}, nil
	}
	if !slices.Contains(names, machine) {
		return page.Absent{}, nil
	}
	document, err := n.Place(ctx, machine)
	return read(name, document, err)
}

func read(name string, document page.Document, err error) (page.Read, error) {
	var refused *failure.Error
	switch {
	case err == nil:
		return page.Answered{Document: document}, nil
	case errors.As(err, &refused):
		return page.Refusal{Marked: string(refused.Mode.Code), Why: refused.Mode.When}, nil
	}
	return nil, contract.Unsound.Because(name, err)
}
