package calls

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/settings"
)

func TakeBack(ctx context.Context, d Deps, app string) (answer []settings.Change, err error) {
	// invariant: an app's removal takes back the settings applied here that
	// it carries (Owed), as off takes them back, and never turns one off
	// here: the app's next install applies it again when its then names it,
	// and an apply by name does in any case. A value of the owner's is
	// left, and said; a setting with nothing of station's here is not named.
	defer func() { answer = settings.Answered(answer) }()
	off := offThisMac(d)
	var changes []settings.Change
	for _, it := range d.Settings.Owed(app) {
		if off[it.Name] || !d.Settings.Lives(it) {
			continue
		}
		row, now := judge(ctx, d, it, off)
		holds, err := recorded(ctx, d, it)
		if err == nil && !holds && row.State != settings.StateApplied && row.State != settings.StateChangedSince && now.Kept == "" {
			continue
		}
		change, done := undo(ctx, d, it, "take back", row, now)
		if done {
			if err := forget(ctx, d, it); err != nil {
				return changes, err
			}
		}
		changes = append(changes, change)
	}
	return changes, nil
}
