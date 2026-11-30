package library

import (
	"context"
	"strings"

	"spwn.sh/core/machine/plugin/contract"
	"spwn.sh/core/plugin"
)

// value: the plugins of the Library as the program hands them: a plugin's file by its name, and the names of all.
type Files struct {
	Read  func(ctx context.Context, name string) (raw []byte, found bool, err error)
	Names func(ctx context.Context) ([]string, error)
}

// invariant: a plugin's file is read through the one description of the plugin API: one that does not fit it is
// refused, every sentence of its refusal said, and never read in part.
func (f Files) Plugin(ctx context.Context, name string) (plugin.Manifest, bool, error) {
	if f.Read == nil {
		return plugin.Manifest{}, false, nil
	}
	raw, found, err := f.Read(ctx, name)
	if err != nil || !found {
		return plugin.Manifest{}, found, err
	}
	manifest, _, refusals := plugin.Document.Parse(name, raw)
	if len(refusals) > 0 {
		return plugin.Manifest{}, true, contract.Unfit.Of(name + ": " + strings.Join(refusals.Sentences(), "; "))
	}
	return manifest, true, nil
}

func (f Files) Plugins(ctx context.Context) ([]string, error) {
	if f.Names == nil {
		return nil, nil
	}
	return f.Names(ctx)
}
