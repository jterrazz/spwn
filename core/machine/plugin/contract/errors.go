package contract

import "spwn.sh/core/kernel/failure"

var (
	Unknown = failure.Mode{
		Code:   "plugins.unknown",
		Type:   failure.NotFound,
		When:   "a plugin to install, or one it requires, is held by no source of the Library",
		Repair: "name a plugin `spwn library list` shows, or add the source that holds it",
	}
	Cycle = failure.Mode{
		Code:   "plugins.cycle",
		Type:   failure.Refused,
		When:   "plugins require each other in a ring, so none can be installed first",
		Repair: "take one `requires` of the ring out of its plugin's file",
	}
	NoMethod = failure.Mode{
		Code:   "plugins.no-method",
		Type:   failure.Refused,
		When:   "the app of the plugin has no method for the system of the machine",
		Repair: "install it on a machine of a system it names, or add a method for this one to its file",
	}
	RecordUnreadable = failure.Mode{
		Code:   "plugins.record-unreadable",
		Type:   failure.Failed,
		When:   "what an earlier install added could not be read, so nothing is installed or removed over it",
		Repair: "run `spwn memory dump` to read the record, then remove the plugin again",
	}
	UnknownWrites = failure.Mode{
		Code:   "plugins.unknown-writes",
		Type:   failure.Refused,
		When:   "a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran",
		Repair: "read the step named above, then run it again with `--confirm` and the plugin's name to give your word",
	}
	Escalates = failure.Mode{
		Code:   "plugins.escalates",
		Type:   failure.Refused,
		When:   "a step that is no admin step calls a program that reaches root by itself, so nothing of the plan ran",
		Repair: "mark the plugin or its method `needs: sudo` and take the climb out of its words, so its steps run through the one port of root",
	}
	SourceChanged = failure.Mode{
		Code:   "plugins.source-changed",
		Type:   failure.Refused,
		When:   "the plugin's app in the Library, or the body its script fetches, is no longer the one its install ran, and it was not named again, so nothing ran",
		Repair: "run `spwn plugins show` on it to read what it runs now, then install it again with `--confirm` and its name; if its way changed, remove it first",
	}
	ScriptTooLarge = failure.Mode{
		Code:   "plugins.script-too-large",
		Type:   failure.Refused,
		When:   "the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran",
		Repair: "install what the script installs by another method of the plugin, or run the script yourself on the machine",
	}
	Unfit = failure.Mode{
		Code:   "plugins.unfit",
		Type:   failure.Refused,
		When:   "the file of the plugin does not fit the plugin API, so nothing of it is installed",
		Repair: "run `spwn library validate` on the plugin, and repair what it names",
	}
	RecordUnwritten = failure.Mode{
		Code:   "plugins.record-unwritten",
		Type:   failure.Failed,
		When:   "the record of what an install adds could not be written, so its manager was not run",
		Repair: "read the reason, then install the plugin again",
	}
	RootRefused = failure.Mode{
		Code:   "plugins.root-refused",
		Type:   failure.Refused,
		When:   "the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran",
		Repair: "read the reason, then run it again and give the rights when the plan asks for them",
	}
	RootKept = failure.Mode{
		Code:   "plugins.root-kept",
		Type:   failure.Failed,
		When:   "the steps ran, but the rights of an administrator given for the plan could not be given back at its end",
		Repair: "give them back yourself with `sudo -k` in a terminal on the machine",
	}
	StepFailed = failure.Mode{
		Code:   "plugins.step-failed",
		Type:   failure.Failed,
		When:   "a step did not succeed on the machine; the steps after it were not run, and the record says what the machine holds now",
		Repair: "read what the step answered, repair it on the machine, then run it again",
	}
	Widens = failure.Mode{
		Code:   "plugins.removal-widens",
		Type:   failure.Refused,
		When:   "the manager would remove more than the plugin's install added, so nothing was removed",
		Repair: "remove the programs named above yourself, if you want them gone, then remove the plugin again",
	}
	NotInstalled = failure.Mode{
		Code:   "plugins.not-installed",
		Type:   failure.NotFound,
		When:   "the machine holds no record of an install of that plugin",
		Repair: "run `spwn plugins list` to read what the machine carries",
	}
	NoWay = failure.Mode{
		Code:   "plugins.no-way",
		Type:   failure.Refused,
		When:   "the plugin's app has no method of that manager for the system of the machine",
		Repair: "run `spwn plugins show` on the plugin, then name a manager one of its methods installs by",
	}
)
