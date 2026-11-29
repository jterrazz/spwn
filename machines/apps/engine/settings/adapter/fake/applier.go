package fake

import (
	"context"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	"github.com/jterrazz/studio-station/apps/engine/settings/contract"
	"github.com/jterrazz/studio-station/apps/engine/world"
)

type Applier struct {
	w    *world.World
	mac  string
	kind catalog.EffectKind
}

var (
	_ contract.Applier  = (*Applier)(nil)
	_ contract.Keeper   = (*Applier)(nil)
	_ contract.Recorder = (*Applier)(nil)
	_ contract.Valued   = (*Applier)(nil)
)

const Ours = "Machines'"

func ApplierOf(w *world.World, mac string, kind catalog.EffectKind) *Applier {
	return &Applier{w: w, mac: mac, kind: kind}
}

func NewApplier(kind catalog.EffectKind) *Applier {
	w := &world.World{ThisMac: "this-mac"}
	w.Mac("this-mac")
	return ApplierOf(w, "this-mac", kind)
}

func (a *Applier) Kind() catalog.EffectKind { return a.kind }

func (a *Applier) held() map[string]string {
	m := a.w.Mac(a.mac)
	if m.Settings == nil {
		m.Settings = map[string]string{}
	}
	return m.Settings
}

func (a *Applier) Edit(name, text string) {
	// value: the owner writes their own text in place of a setting's.
	a.w.Lock()
	defer a.w.Unlock()
	a.held()[name] = text
}

// value: what station sets for a setting, the catalogue's values; one that
// declares none sets station's own text.
func wants(it catalog.Setting) []settings.KeyValue {
	if sets := settings.Sets(it); len(sets) > 0 {
		return sets
	}
	return []settings.KeyValue{{Key: it.Name, Value: Ours}}
}

func encode(values []settings.KeyValue) string {
	lines := make([]string, len(values))
	for i, kv := range values {
		lines[i] = kv.Key + "=" + kv.Value
	}
	return strings.Join(lines, "\n")
}

func decode(name, text string) []settings.KeyValue {
	var out []settings.KeyValue
	for _, line := range strings.Split(text, "\n") {
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			return []settings.KeyValue{{Key: name, Value: text}}
		}
		out = append(out, settings.KeyValue{Key: k, Value: v})
	}
	return out
}

func (a *Applier) Observe(_ context.Context, it catalog.Setting) (settings.Observation, error) {
	a.w.Lock()
	defer a.w.Unlock()
	want := wants(it)
	text, ok := a.held()[it.Name]
	if !ok {
		return settings.Observation{State: catalog.StateAbsent, After: want}, nil
	}
	o := settings.Observation{State: catalog.StateOK, Digest: text, Before: decode(it.Name, text), After: want}
	if text != encode(want) {
		o.State, o.Detail = catalog.StateDegraded, "differs from Machines'"
	}
	return o, nil
}

func (a *Applier) Apply(_ context.Context, it catalog.Setting, _ map[string]string, _ settings.Write) (settings.Change, error) {
	a.w.Lock()
	defer a.w.Unlock()
	a.held()[it.Name] = encode(wants(it))
	return settings.Change{Steps: []settings.ChangeStep{{Label: it.Name, State: catalog.StateOK, Detail: "applied"}}}, nil
}

func (a *Applier) Undo(_ context.Context, it catalog.Setting) (settings.Change, error) {
	a.w.Lock()
	defer a.w.Unlock()
	if a.held()[it.Name] != encode(wants(it)) {
		return settings.Change{Steps: []settings.ChangeStep{{Label: it.Name, State: catalog.StateOK, Detail: "yours, kept"}}}, nil
	}
	delete(a.held(), it.Name)
	return settings.Change{Steps: []settings.ChangeStep{{Label: it.Name, State: catalog.StateOK, Detail: "undone"}}}, nil
}

func (*Applier) Holds(context.Context, catalog.Setting) (bool, error) {
	// value: false: the fake keeps no record of its own, so off goes by the
	// row alone.
	return false, nil
}

func (*Applier) Left(context.Context, []catalog.Setting) (map[string][]string, error) {
	return nil, nil
}

func (*Applier) TakeBack(context.Context, string) (settings.Change, error) {
	return settings.Change{}, nil
}

func (a *Applier) Given(_ context.Context, it catalog.Setting, _ map[string]string) (settings.Given, error) {
	// value: the fake's Apply writes Machines' own text whatever values it
	// is given, and over any text: it holds them only while it holds that
	// text, and leaves nothing.
	a.w.Lock()
	defer a.w.Unlock()
	return settings.Given{Held: a.held()[it.Name] == encode(wants(it))}, nil
}

func (*Applier) Kept(context.Context, catalog.Setting) error {
	// value: nil: an edit the fake keeps through Undo acts no more, so
	// keeping it is the end of it.
	return nil
}
