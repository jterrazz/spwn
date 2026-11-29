package contract

import "spwn.sh/core/kernel/failure"

var (
	UnknownSetting = failure.Mode{
		Code:   "setting.unknown-setting",
		Type:   failure.NotFound,
		When:   "no entry of the store and no part of the program declares this setting",
		Repair: "add `store/setting/<name>/entry.yaml`, or check the name",
	}
	BadValue = failure.Mode{
		Code:   "setting.bad-value",
		Type:   failure.Refused,
		When:   "the setting does not take this value",
		Repair: "give one of the values the setting declares",
	}
	NotSet = failure.Mode{
		Code:   "setting.not-set",
		Type:   failure.NotFound,
		When:   "the setting was never set on this machine",
		Repair: "set it first with `setting set`",
	}
	NotApplied = failure.Mode{
		Code:   "setting.not-applied",
		Type:   failure.Failed,
		When:   "a step of the setting did not succeed on the machine, and the value was not kept",
		Repair: "check that the machine is running, then run it again",
	}
	StoreFailed = failure.Mode{
		Code:   "setting.store-failed",
		Type:   failure.Failed,
		When:   "the settings could not be read or written",
		Repair: "check the rights of the `.spwn/` and `store/` folders, then run it again",
	}
)
