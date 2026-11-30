package gateway

import "context"

// value: the preferences of this Mac as the engine keeps them: one read in its order, Machinefile, memory, default,
// with where its value came from; and one kept in the memory.
type Preferences interface {
	Get(ctx context.Context, name string) (value, from string, err error)
	Keep(ctx context.Context, name, value string) error
}

// value: the folders of the program's data, made below the home through the one door, each with every folder on its
// way, none followed through a link; it answers each folder from `~/`.
type Folders interface {
	Make(ctx context.Context) ([]string, error)
	Planned() ([]string, error)
}
