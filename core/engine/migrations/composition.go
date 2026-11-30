package migrations

import (
	"context"

	memory "spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/engine/migrations/internal/domain"
	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

// value: the chain, in order, from a memory that starts empty. The journal starts empty too, since nothing of the
// released program is read.
var steps = []memory.Step{
	{
		Number: 1,
		Says:   "the switches of the extensions are kept, one row per machine and extension turned by its owner",
		Shapes: map[string]string{"extensions.switches": "576b7bc137905e75"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 2,
		Says:   "the journal is kept, and starts empty",
		Shapes: map[string]string{"journal.lines": "2c7cc6bb1f1dffb7"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 3,
		Says:   "the book of the devices this Mac lets in is kept, one document whose head the keychain holds",
		Shapes: map[string]string{"device.book": "a4459e1519e5737f"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 4,
		Says:   "the shared sources this Mac follows are kept, one row per source, and start empty",
		Shapes: map[string]string{"sources.followed": "121dd8e067edb0e9"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 5,
		Says:   "the book of the vault is kept: the name, the kind and the grants of each secret, never its value",
		Shapes: map[string]string{"vault.book": "30f99555e48e447d"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 6,
		Says:   "what each device tried through the link is kept, one row per key, and starts empty",
		Shapes: map[string]string{"findings.tried": "858df6d66f7bb583"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 7,
		Says:   "the machines the engine made are kept, one record each, the fact that Spwn made them",
		Shapes: map[string]string{"machine.machines": "5dab04f162318214"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 8,
		Says:   "the needs the owner cleared at this Mac are kept, one row per need, and start empty",
		Shapes: map[string]string{"findings.cleared": "5c47b53a48075619"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 9,
		Says:   "the install records of the plugins are kept, one row per plugin and machine with the source each install ran, and start empty",
		Shapes: map[string]string{"plugins.installs": "176db5e4db9a5c51"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 10,
		Says:   "the name of this Mac spwn init gave is kept, one record, and starts empty",
		Shapes: map[string]string{"setup.name": "a745579dd5ffe8f3"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 11,
		Says:   "an install record may be a script's, which keeps the digest of the body it fetched; every record kept before reads as it was",
		Shapes: map[string]string{"plugins.installs": "8f31412d52640ae8"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 12,
		Says:   "the images the engine fetched are kept, one record each, with the digest each was fetched by",
		Shapes: map[string]string{"machine.images": "00f09651182067bf"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 13,
		Says:   "a machine the engine made names the folders of the home it shares, none in a record that says none",
		Shapes: map[string]string{"machine.machines": "0f8d4df959425b2f"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 14,
		Says:   "a machine the engine made pins the host key its first lockdown printed, none in a record never locked down",
		Shapes: map[string]string{"machine.machines": "e42391cc7208944b"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 15,
		Says:   "an image may be built here, from a Machinefile named by its Library name or its path, whose digest and system its record keeps; every record of an image fetched reads as it was",
		Shapes: map[string]string{"machine.images": "ec72e05e0c26121e"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 16,
		Says:   "a machine the engine made may say the name a rename under way gives it, none in a record no rename moves",
		Shapes: map[string]string{"machine.machines": "f8d2ddedcfa4f2cb"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
	{
		Number: 17,
		Says:   "a clear may name the Mac, the machine and the check of its need, which a rename of the machine carries it by; a clear kept before names none, and reads as it was",
		Shapes: map[string]string{"findings.cleared": "a967e38637c2147a"},
		Change: func(context.Context, memory.Rows) error { return nil },
	},
}

// value: the steps the memory runs when the engine opens it.
func Chain() []memory.Step { return steps }

// invariant: the program is refused when it is composed if a kept store's shape has no step, never when the memory
// is opened.
func Check(stores []record.Store) error { return domain.Owed(stores, steps) }

// value: the print of a shape, which a step names a kept store with.
func Print(document schema.Described) string { return domain.Print(document) }
