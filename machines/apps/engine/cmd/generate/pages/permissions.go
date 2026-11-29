package pages

import (
	"github.com/jterrazz/studio-station/apps/engine/machines"
	"github.com/jterrazz/studio-station/apps/engine/page"
	pagepermissions "github.com/jterrazz/studio-station/apps/engine/pages/permissions"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

// value: the mini's permissions as its engine read them, with Spwn.app
// carrying the engine: nothing it can tell yet, Local Network refused
// with its fix, approved, and still checking.
func permissionsPages() []Fixture {
	of := func(read machines.LocalNetwork) page.Page {
		return pagepermissions.Page(permissions.ListingOf("mac-mini", read, true), thisMacContext())
	}
	return append(states("permissions",
		pending(of(machines.LocalNetworkApproved)),
		of(""),
		failure("permissions", "permissions", "the engine is not running", "station engine start"),
		of(machines.LocalNetworkNotApproved),
	), Fixture{"permissions.approved", of(machines.LocalNetworkApproved)}, Fixture{"permissions.checking", of(machines.LocalNetworkChecking)})
}
