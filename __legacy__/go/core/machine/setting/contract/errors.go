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
	NotHere = failure.Mode{
		Code:   "settings.not-here-yet",
		Type:   failure.Refused,
		When:   "a setting that changes files would change this Mac's, which stay the released Spwn's until Spwn Next replaces it here",
		Repair: "set it on a machine of the fleet, or once Spwn Next has replaced the released Spwn on this Mac",
	}
	NoHome = failure.Mode{
		Code:   "settings.no-home",
		Type:   failure.Failed,
		When:   "the files of the machine's home have no door a block can be written through",
		Repair: "set it again once the machine's home has a door; nothing was written",
	}
	OwnersBlock = failure.Mode{
		Code:   "settings.owners-block",
		Type:   failure.Refused,
		When:   "a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written",
		Repair: "take the block out of the file, or set the value it holds, then set it again",
	}
	DeletedBlock = failure.Mode{
		Code:   "settings.deleted-block",
		Type:   failure.Refused,
		When:   "a file no longer holds the block Spwn wrote there: the owner took it out, and Spwn does not write it back; nothing was written",
		Repair: "put the block back as Spwn wrote it, markers included, and set it again, or take the setting back with `settings unset` (from a Machinefile, `machinefile apply --remove` once the file no longer names it)",
	}
	Damaged = failure.Mode{
		Code:   "settings.damaged-block",
		Type:   failure.Refused,
		When:   "the markers of the setting's block in a file do not pair; nothing was written",
		Repair: "mend the markers at the lines said, then set it again",
	}
	StoreFailed = failure.Mode{
		Code:   "settings.store-failed",
		Type:   failure.Failed,
		When:   "the settings could not be read or written",
		Repair: "check the rights of the `.spwn/` and `store/` folders, then run it again",
	}
)
