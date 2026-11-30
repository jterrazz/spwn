package contract

import (
	"context"
	"errors"

	"spwn.sh/core/kernel/schema"
)

// value: a shared source this Mac follows, as the memory keeps it: the name its files are given, the address its
// repository is reached at, the folder of that repository its files are under, and the commit its copy stands at.
type Source struct {
	Name    string `json:"name"`
	Address string `json:"address"`
	Folder  string `json:"folder,omitempty"`
	Commit  string `json:"commit"`
}

var SourceDocument = schema.Document[Source]{Kind: "source", Address: "core/engine/engine/README.md", Root: schema.Object("a shared source", "A repository this Mac follows, and the commit its copy stands at.", func(s *Source, f *schema.Fields) {
	schema.Required(f, "name", &s.Name, schema.String(schema.Pattern(`^[a-z][a-z0-9-]*$`, "a name in kebab-case")), "the name its files are given, @<name>/...", schema.Label)
	schema.Required(f, "address", &s.Address, schema.String(schema.Pattern(`^(https://|ssh://|[A-Za-z0-9._-]+@)`, "an address over https or ssh")), "the address its repository is reached at", schema.Link)
	schema.Optional(f, "folder", &s.Folder, schema.String(), "the folder of the repository its files are under; its root when absent", schema.Label)
	schema.Required(f, "commit", &s.Commit, schema.String(schema.Pattern(`^[0-9a-f]{40,64}$`, "a commit")), "the commit its copy stands at", schema.Label)
})}

// value: the shared sources this Mac follows, one record each of the memory, which the engine keeps for the Library a
// program lists beside it: a primitive keeps no record of another brick's noun, so the engine keeps this one.
type Sources interface {
	List(ctx context.Context) ([]Source, error)
	Get(ctx context.Context, name string) (Source, bool, error)
	// invariant: a source is written in one step with what the memory holds: one of that name at another address is
	// never written over (ErrTaken), and the same one is written as it is now.
	Follow(ctx context.Context, source Source) error
	Forget(ctx context.Context, name string) error
}

var ErrTaken = errors.New("a source of that name is followed at another address")
