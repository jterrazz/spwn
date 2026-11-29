package calls

import (
	"context"
	"strings"
	"time"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/settings"
	settingscontract "github.com/jterrazz/studio-station/apps/engine/settings/contract"
)

const ReadBudget = 5 * time.Second

// invariant: a package runs through the Applier of its effect's kind, found
// by that key alone: the family holds no list of the procedures a station
// carries. An effect no Applier writes is an error, never a silent success.
func (s *Catalogue) handler(it catalog.Setting) (handler, error) {
	a, ok := s.appliers.For(it)
	if !ok {
		return handler{}, unhandled(it)
	}
	h := handler{
		install: func(ctx context.Context, values map[string]string, by settings.Write) (settings.Change, error) {
			return a.Apply(ctx, it, values, by)
		},
	}
	if !it.RunOnce {
		h.check = func(ctx context.Context) (catalog.State, string) {
			o, err := a.Observe(ctx, it)
			if err != nil {
				return catalog.StateBroken, firstLine(err.Error())
			}
			return o.State, o.Detail
		}
	}
	if it.Reversible {
		h.uninstall = func(ctx context.Context) (settings.Change, error) { return a.Undo(ctx, it) }
	}
	return h, nil
}

// value: a procedure no Applier of this program answers is one a newer
// catalog named: every procedure this station carries is compiled in with
// its Applier.
func unhandled(it catalog.Setting) error {
	if p, ok := it.Effect.(catalog.Procedure); ok {
		return &settings.UnhandledError{Package: it.Name, Builtin: p.Name()}
	}
	return &settings.UnhandledError{Package: it.Name}
}

func (s *Catalogue) Appliers() settingscontract.Appliers { return s.appliers }

func firstLine(s string) string {
	line, _, _ := strings.Cut(strings.TrimSpace(s), "\n")
	return line
}
