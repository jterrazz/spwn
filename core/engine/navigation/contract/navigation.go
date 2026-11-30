package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/page"
)

type NoInput struct{}

type Pages struct {
	Pages []page.Listed `json:"pages"`
}

// value: the page that is read, by the name its entry opens, and never by a route; the span its document offers, when
// one is picked; and, for a page read over every machine, the scope picked, `all` when none is.
type Asked struct {
	Page  string `json:"page" call:"argument" help:"the name an entry of the tree opens"`
	Span  string `json:"span,omitempty" call:"flag" help:"the span the page is read over, one its document offers"`
	Scope string `json:"scope,omitempty" call:"flag" help:"for a page of every machine: all, or the name of one machine"`
}

var (
	Unsound = failure.Mode{
		Code:   "navigation.unsound",
		Type:   failure.Failed,
		When:   "a part of the program answered a page that is no sound document",
		Repair: "report it: the presenter of that page owes a document its pattern holds",
	}
	Unread = failure.Mode{
		Code:   "navigation.fleet-unread",
		Type:   failure.Failed,
		When:   "the machines could not be listed, so no page of a machine could be named",
		Repair: "run `machines list` to read why, then list the pages again",
	}
	Unlisted = failure.Mode{
		Code:   "navigation.unlisted",
		Type:   failure.Failed,
		When:   "the tree built from what the parts gave is not sound",
		Repair: "report it: a page of this build has no title or no name",
	}
)

var Read = call.Declaration[NoInput, page.Navigation]{
	Name:    "navigation.read",
	Summary: "Read the tree of each space and of each machine, built from what every part of the program gave.",
	Example: "navigation read",
	Errors:  []failure.Mode{Unlisted},
}

var List = call.Declaration[NoInput, Pages]{
	Name:    "pages.list",
	Summary: "List every page this build can read, by the name an entry of the tree opens.",
	Example: "pages list",
	Errors:  []failure.Mode{Unread},
}

var Page = call.Declaration[Asked, page.Read]{
	Name:    "pages.read",
	Summary: "Read one page of blocks: the call of its part is asked, and its presenter folds the answer into a document.",
	Example: "pages read machine/dev/example",
	Errors:  []failure.Mode{Unsound},
}
