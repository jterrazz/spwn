package page

import (
	"encoding/json"
	"fmt"
	"slices"
)

// value: a count or a size said at the end of an entry's row, as a number in its unit, urgent when it waits for the
// owner.
type Note struct {
	Amount Quantity `json:"amount"`
	Urgent bool     `json:"urgent"`
}

// value: the space every machine is listed in.
const Machines = "machine"

// value: the scope of a page read over every machine that holds them all.
const Everywhere = "all"

// invariant: a machine is named as a place of the tree once, here: `machine/<machine>`, the page its entry opens. The
// tree writes it, a row of a page that names a machine opens it, and a face holds it as it was given.
func MachinePlace(machine string) string {
	return Machines + "/" + machine
}

// value: one entry of a tree: the page it opens, by name and never by route, the label it is read by, and its mark,
// the name of an icon or, for an entry nested under the one above it, the name of a data colour.
type Entry struct {
	Label  string `json:"label"`
	Mark   string `json:"mark"`
	Nested bool   `json:"nested"`
	Note   *Note  `json:"note,omitempty"`
	Page   string `json:"page"`
}

// value: why a group lists nothing: the refusal of who was asked, or nothing while it has not answered yet.
type Unread struct {
	Why string `json:"why,omitempty"`
}

// value: a group of entries, under its title when it has one. A group that was not read lists nothing and says so:
// the tree never waits on what is far.
type Group struct {
	Entries []Entry `json:"entries"`
	Title   string  `json:"title,omitempty"`
	Unread  *Unread `json:"unread,omitempty"`
}

// value: how many things wait for the owner outside any space.
type Waiting struct {
	Inbox    int `json:"inbox"`
	Settings int `json:"settings"`
}

// value: the way out of the tree of a place: the page of its space it goes back to, and the words that say so.
type Back struct {
	Label string `json:"label"`
	Page  string `json:"page"`
}

// value: a place that has a tree of its own, drawn in place of the tree of its space while one of its pages is open:
// the entry that opens it, the state it is in, its groups, and the way back.
// invariant: the page of every entry of its groups is named under the page of its own entry.
type Place struct {
	Back   Back    `json:"back"`
	Badge  *Stamp  `json:"badge,omitempty"`
	Entry  Entry   `json:"entry"`
	Groups []Group `json:"groups"`
}

// value: the inbox: what needs the owner, then what waits on someone else, each an entry that opens the page that
// answers it.
type Inbox struct {
	Needs []Entry `json:"needs"`
	Waits []Entry `json:"waits"`
}

// value: the navigation of the program: the tree of each of the three spaces, the inbox, the places that have a tree
// of their own, and what waits outside them.
type Navigation struct {
	Agent   []Group  `json:"agent"`
	Inbox   *Inbox   `json:"inbox,omitempty"`
	Machine []Group  `json:"machine"`
	OS      []Group  `json:"os"`
	Places  []Place  `json:"places,omitempty"`
	Waiting *Waiting `json:"waiting,omitempty"`
}

// value: what a page reads in one line where it is not open: what was read, and the state it says, when it says one.
type Line struct {
	Says  string `json:"says"`
	State *Stamp `json:"state,omitempty"`
}

// value: one page a face can read, as `pages.list` lists it: the name an entry of the tree opens, the line it reads
// where it is not open, when it reads one, and its title.
type Listed struct {
	Page    string `json:"page"`
	Reading *Line  `json:"reading,omitempty"`
	Title   string `json:"title"`
}

func (g Group) MarshalJSON() ([]byte, error) {
	type fields Group
	g.Entries = listed(g.Entries)
	return json.Marshal(fields(g))
}

func (p Place) MarshalJSON() ([]byte, error) {
	type fields Place
	p.Groups = listed(p.Groups)
	return json.Marshal(fields(p))
}

func (i Inbox) MarshalJSON() ([]byte, error) {
	type fields Inbox
	i.Needs, i.Waits = listed(i.Needs), listed(i.Waits)
	return json.Marshal(fields(i))
}

func (n Navigation) MarshalJSON() ([]byte, error) {
	type fields Navigation
	n.Agent, n.Machine, n.OS = listed(n.Agent), listed(n.Machine), listed(n.OS)
	return json.Marshal(fields(n))
}

func (e Entry) whole() bool {
	return e.Label != "" && e.Mark != "" && e.Page != ""
}

func sound(where string, groups []Group, under string) error {
	for i, group := range groups {
		if group.Unread != nil && len(group.Entries) > 0 {
			return fmt.Errorf("group %d of %s was not read, and lists entries", i+1, where)
		}
		for _, entry := range group.Entries {
			if !entry.whole() {
				return fmt.Errorf("an entry of group %d of %s has no label, no mark or opens no page", i+1, where)
			}
			if under != "" && (len(entry.Page) <= len(under) || entry.Page[:len(under)+1] != under+"/") {
				return fmt.Errorf("the entry %s of %s is not named under %s", entry.Page, where, under)
			}
		}
	}
	return nil
}

// invariant: a navigation is sound before it is sent: every entry has a label, a mark and the page it opens, a group
// that was not read lists nothing, a place says its way back and names its pages under its own, and every entry of
// the inbox opens a page.
func (n Navigation) Sound() error {
	for _, space := range []struct {
		name   string
		groups []Group
	}{{"agent", n.Agent}, {"machine", n.Machine}, {"os", n.OS}} {
		if err := sound("the space "+space.name, space.groups, ""); err != nil {
			return err
		}
	}
	if n.Inbox != nil {
		for _, entry := range append(slices.Clone(n.Inbox.Needs), n.Inbox.Waits...) {
			if !entry.whole() {
				return fmt.Errorf("an entry of the inbox has no label, no mark or opens no page")
			}
		}
	}
	for _, place := range n.Places {
		switch {
		case !place.Entry.whole():
			return fmt.Errorf("a place has an entry with no label, no mark or no page")
		case place.Back.Label == "" || place.Back.Page == "":
			return fmt.Errorf("the place %s does not say its way back", place.Entry.Page)
		}
		if err := sound("the place "+place.Entry.Page, place.Groups, place.Entry.Page); err != nil {
			return err
		}
	}
	return nil
}
