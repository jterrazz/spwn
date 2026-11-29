package page

import (
	"encoding/json"
	"fmt"
)

// value: a count or a size said at the end of an entry's row, urgent when it waits for the owner.
type Note struct {
	Text   string `json:"text"`
	Urgent bool   `json:"urgent"`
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

// value: the navigation of the program: the tree of each of the three spaces, and what waits outside them.
type Navigation struct {
	Agent   []Group  `json:"agent"`
	Machine []Group  `json:"machine"`
	OS      []Group  `json:"os"`
	Waiting *Waiting `json:"waiting,omitempty"`
}

func (g Group) MarshalJSON() ([]byte, error) {
	type fields Group
	g.Entries = listed(g.Entries)
	return json.Marshal(fields(g))
}

func (n Navigation) MarshalJSON() ([]byte, error) {
	type fields Navigation
	n.Agent, n.Machine, n.OS = listed(n.Agent), listed(n.Machine), listed(n.OS)
	return json.Marshal(fields(n))
}

// invariant: a navigation is sound before it is sent: every entry has a label, a mark and the page it opens, and a
// group that was not read lists nothing.
func (n Navigation) Sound() error {
	for space, groups := range map[string][]Group{"agent": n.Agent, "machine": n.Machine, "os": n.OS} {
		for i, group := range groups {
			if group.Unread != nil && len(group.Entries) > 0 {
				return fmt.Errorf("group %d of the space %s was not read, and lists entries", i+1, space)
			}
			for _, entry := range group.Entries {
				if entry.Label == "" || entry.Mark == "" || entry.Page == "" {
					return fmt.Errorf("an entry of group %d of the space %s has no label, no mark or opens no page", i+1, space)
				}
			}
		}
	}
	return nil
}
