package contract

import "spwn.sh/core/kernel/failure"

var (
	Unknown = failure.Mode{
		Code:   "plugin.unknown",
		Type:   failure.NotFound,
		When:   "a plugin to install, or one it requires, is held by no source of the Library",
		Repair: "name a plugin `spwn library list` shows, or add the source that holds it",
	}
	Cycle = failure.Mode{
		Code:   "plugin.cycle",
		Type:   failure.Refused,
		When:   "plugins require each other in a ring, so none can be installed first",
		Repair: "take one `requires` of the ring out of its plugin's file",
	}
	NoMethod = failure.Mode{
		Code:   "plugin.no-method",
		Type:   failure.Refused,
		When:   "the app of the plugin has no method for the system of the machine",
		Repair: "install it on a machine of a system it names, or add a method for this one to its file",
	}
	RecordUnreadable = failure.Mode{
		Code:   "plugin.record-unreadable",
		Type:   failure.Failed,
		When:   "what an earlier install added could not be read, so nothing is installed or removed over it",
		Repair: "run `spwn memory dump` to read the record, then remove the plugin again",
	}
)
