package navigation

import (
	"context"

	"spwn.sh/core/engine/navigation/contract"
	"spwn.sh/core/engine/navigation/internal/application"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/page"
)

// value: a page a part of the program gave, as the engine hands it: its id, its title, the icon and the place the tree
// lists it under, the space of its part, what reads it for a machine under the span picked, nil for a page whose body
// is code, what reads it over every machine of a scope, nil for a page read one machine at a time, whether its
// part is on for a machine, nil for a part that is on everywhere, and whether its part is an outline, whose page is
// listed and read by nothing yet. A page of a space, which a brick of the core gives and which is read once for its
// whole space, says the group of its space that lists it, and what reads it, nil while its brick does not answer it.
type Page struct {
	ID      string
	Title   string
	Icon    string
	Order   int
	Space   string
	Read    func(ctx context.Context, machine, span string) (page.Document, error)
	Every   func(ctx context.Context, machines []string, scope, span string) (page.Document, error)
	On      func(ctx context.Context, machine string) bool
	Outline bool
	Group   string
	Whole   func(ctx context.Context) (page.Document, error)
}

// value: what the engine collected: every page a part gave, the names of the machines that are there, and how many
// things one machine needs from its owner; and the page of the place of one machine, the one its entry opens, nil
// when no space gives one.
type Given struct {
	Pages    []Page
	Machines func(ctx context.Context) ([]string, error)
	Needs    func(ctx context.Context, machine string) int
	Place    func(ctx context.Context, machine string) (page.Document, error)
}

// invariant: the brick is handed what the parts gave and names none of them: the tree, its counts, the list of the
// pages and the read of one are built from that alone.
func Compose(given Given) []call.Handler {
	shown := make([]application.Shown, len(given.Pages))
	for i, handed := range given.Pages {
		shown[i] = application.Shown{ID: handed.ID, Title: handed.Title, Icon: handed.Icon, Order: handed.Order, Space: handed.Space, Read: handed.Read, Every: handed.Every, On: handed.On, Outline: handed.Outline, Group: handed.Group, Whole: handed.Whole}
	}
	navigation := application.Navigation{Pages: shown, Machines: given.Machines, Needs: given.Needs, Place: given.Place}
	return []call.Handler{
		call.Bind(contract.Read, navigation.Tree),
		call.Bind(contract.List, navigation.List),
		call.Bind(contract.Page, navigation.Page),
	}
}
