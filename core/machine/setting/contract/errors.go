package contract

import "spwn.sh/core/kernel/failure"

var (
	UnknownSetting = failure.Mode{
		Code:   "settings.unknown-setting",
		Type:   failure.NotFound,
		When:   "no plugin of the store holds this setting",
		Repair: "declare it in the file of a plugin, `store/plugins/<name>.yaml`, under `settings`, or check the name",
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
	NotApplied = failure.Mode{
		Code:   "settings.not-applied",
		Type:   failure.Failed,
		When:   "a step of the setting did not succeed on the machine, and the value was not kept",
		Repair: "check that the machine is running, then run it again",
	}
	StoreFailed = failure.Mode{
		Code:   "settings.store-failed",
		Type:   failure.Failed,
		When:   "the settings could not be read or written",
		Repair: "check the rights of the `.spwn/` and `store/` folders, then run it again",
	}
)
