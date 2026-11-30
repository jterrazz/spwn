package calls

import (
	"context"

	"github.com/jterrazz/studio-station/apps/engine/settings"
)

func TakeBack(ctx context.Context, d Deps, app string) (answer []settings.Change, err error) {
	// invariant: an app's removal takes back the settings it carries (Owed)
	// whose row reads Taken, as off takes them back, and never changes the
	// owner's Off here: one that is on is applied again by the app's next
	// install when its then names it, and one that is off stays off. A
	// value of the owner's is left, and said; a setting with nothing of
	// station's here is not named.
	defer func() { answer = settings.Answered(answer) }()
	off := offThisMac(d)
	held := leftOf(ctx, d)
	var changes []settings.Change
	for _, it := range d.Settings.Owed(app) {
		if !d.Settings.Lives(it) {
			continue
		}
		row, now := judge(ctx, d, it, off)
		row = withLeft(row, held)
		if !row.Taken {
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
