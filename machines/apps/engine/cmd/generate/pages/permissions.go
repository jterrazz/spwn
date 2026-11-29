package pages

import (
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagepermissions "github.com/jterrazz/studio-station/apps/engine/pages/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// value: the mini's permissions as its engine read them, with Spwn.app
// carrying the engine: nothing it can tell yet, Local Network refused
// with its fix, approved, and still checking.
func permissionsPages() []Fixture {
	of := func(read permissions.State) page.Page {
		return pagepermissions.Page(permissions.ListingOf("mac-mini", permissions.ReadsOf(map[permissions.ID]permissions.State{permissions.LocalNetwork: read}), true), thisMacContext())
	}
	return append(states("permissions",
		pending(of(permissions.Approved)),
		of(permissions.Unknown),
		failure("permissions", "permissions", "the engine is not running", "station engine start"),
		of(permissions.Refused),
	), Fixture{"permissions.approved", of(permissions.Approved)}, Fixture{"permissions.checking", of(permissions.Checking)})
}
