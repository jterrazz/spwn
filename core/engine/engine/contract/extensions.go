package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: a page an extension gives: the icon and the place the tree lists it under, its layout, the call that
// answers it, and the code that draws its body, absent for a page whose body is blocks.
type Page struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Icon    string `json:"icon"`
	Order   int    `json:"order"`
	Pattern string `json:"pattern"`
	Call    string `json:"call"`
	Code    string `json:"code,omitempty"`
}

// value: one extension of this build, as a host or a person reads it: every name is an open string given by the
// extension itself, and this contract names none.
type Extension struct {
	Name    string `json:"name"`
	Summary string `json:"summary"`
	// value: `living`, or `outline` for one that is listed and not written: its names are what it will give.
	Status    string   `json:"status"`
	Grants    []string `json:"grants"`
	Kinds     []string `json:"kinds"`
	Calls     []string `json:"calls"`
	Keys      []string `json:"keys"`
	Pages     []Page   `json:"pages"`
	Checks    []string `json:"checks"`
	Jobs      []string `json:"jobs"`
	Histories []string `json:"histories"`
}

type Build struct {
	API        int         `json:"api"`
	Extensions []Extension `json:"extensions"`
}

type NoInput struct{}

var Extensions = call.Declaration[NoInput, Build]{
	Name:    "extensions.list",
	Summary: "List the extensions this build holds, and what each one adds.",
	Example: "extensions list",
}

// value: the extension asked for, by the name it gives itself.
type Named struct {
	Extension string `json:"extension" call:"argument" help:"the name of an extension of this build, as extensions list says it"`
}

var NoExtension = failure.Mode{
	Code:   "engine.no-extension",
	Type:   failure.NotFound,
	When:   "this build holds no extension of that name",
	Repair: "run `extensions list` to read the names",
}

var ExtensionOf = call.Declaration[Named, Extension]{
	Name:    "extensions.show",
	Summary: "Show one extension of this build, and what it adds.",
	Example: "extensions show example",
	Errors:  []failure.Mode{NoExtension},
}
