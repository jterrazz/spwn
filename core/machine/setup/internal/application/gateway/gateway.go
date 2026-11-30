package gateway

import "context"

// value: the name of this Mac as Spwn keeps it in the memory of its engine: its state, never a file of the owner.
type Name interface {
	Get(ctx context.Context) (name string, found bool, err error)
	Keep(ctx context.Context, name string) error
}

// value: the folders of the program's data, made below the home through the one door, each with every folder on its
// way, none followed through a link; it answers each folder from `~/`.
type Folders interface {
	Make(ctx context.Context) ([]string, error)
	Planned() ([]string, error)
}
