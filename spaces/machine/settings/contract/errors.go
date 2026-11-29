package contract

import "spwn.sh/core/failure"

var (
	NoMachine = failure.Mode{
		Code:   "settings.no-machine",
		Type:   failure.NotFound,
		When:   "this host has no machine of that name",
		Repair: "run `machines list` to read the names",
	}
	UnknownSetting = failure.Mode{
		Code:   "settings.unknown-setting",
		Type:   failure.NotFound,
		When:   "no entry of the store and no effect of the program declares this setting",
		Repair: "add `store/setting/<name>/entry.yaml`, or check the name",
	}
	BadValue = failure.Mode{
		Code:   "settings.bad-value",
		Type:   failure.Refused,
		When:   "the setting does not take this value",
		Repair: "give one of the values the setting declares",
	}
	NotSet = failure.Mode{
		Code:   "settings.not-set",
		Type:   failure.NotFound,
		When:   "the setting was never set on this machine",
		Repair: "set it first with `settings set`",
	}
	FleetFailed = failure.Mode{
		Code:   "settings.fleet-failed",
		Type:   failure.Failed,
		When:   "the fleet could not be read, so the machine could not be checked",
		Repair: "check that `machines list` answers, then run it again",
	}
	StoreFailed = failure.Mode{
		Code:   "settings.store-failed",
		Type:   failure.Failed,
		When:   "the settings could not be read or written",
		Repair: "check the rights of the `.spwn/` and `store/` folders, then run it again",
	}
)
