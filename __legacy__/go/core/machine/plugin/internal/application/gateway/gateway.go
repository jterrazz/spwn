package gateway

import (
	"context"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/extension"
	"spwn.sh/core/machine/plugin/contract"
	"spwn.sh/core/plugin"
)

// value: the plugins of the Library, as the program hands them: one read by its name, whether a source holds it, and
// the names of every plugin it holds.
type Library interface {
	Plugin(ctx context.Context, name string) (manifest plugin.Manifest, found bool, err error)
	Plugins(ctx context.Context) ([]string, error)
}

// value: the install records of the engine's memory.
type Records interface {
	// invariant: every record of the machine; one that cannot be read, empty or cut short, is named in damaged and
	// never read as one that added nothing.
	Of(ctx context.Context, machine string) (records []contract.Install, damaged []string, err error)
	// invariant: a record is written whole in one step, over the one it replaces, or the old one is left as it was.
	Put(ctx context.Context, record contract.Install) error
	Forget(ctx context.Context, machine, plugin string) error
}

// value: the one port of root of a machine, which every admin step runs through.
type Root func(ctx context.Context, machine extension.Machine) (system.RootPort, error)
