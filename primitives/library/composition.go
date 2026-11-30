package library

import (
	"io/fs"

	"spwn.sh/core/kernel/call"
	"spwn.sh/primitives/library/contract"
	"spwn.sh/primitives/library/internal/application"
	"spwn.sh/primitives/library/internal/infrastructure/files"
)

// invariant: the one place the Library's adapters meet its contracts; a program lists the brick by calling Compose
// with what ships with it and the project folder the owner's files are in, and knows nothing else of it. This Mac
// follows no shared source until the brick that keeps the sources and the door that runs git are written, so the
// calls `sources.*` are owed and answered by none.
func Compose(shipped fs.FS, project string) []call.Handler {
	return Over(application.Library{Shipped: shipped, Yours: files.Yours{Root: project}, Followed: application.NoSource{}})
}

// value: the calls of the Library over the sources it is handed, which the proofs hand fakes.
func Over(library application.Library) []call.Handler {
	return []call.Handler{
		call.Bind(contract.List, library.List),
		call.Bind(contract.Show, library.Show),
		call.Bind(contract.New, library.New),
		call.Bind(contract.Copy, library.Copy),
		call.Bind(contract.Edit, library.Edit),
		call.Bind(contract.Validate, library.Validate),
	}
}
