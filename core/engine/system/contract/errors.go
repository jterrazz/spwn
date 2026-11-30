package contract

import "spwn.sh/core/kernel/failure"

var (
	Outside = failure.Mode{
		Code:   "system.outside",
		Type:   failure.Refused,
		When:   "the name leaves its folder: it is empty, absolute, climbs with `..`, or is not a clean path",
		Repair: "name the file by a path below its folder, like `notes/plan.md`",
	}
	Link = failure.Mode{
		Code:   "system.link",
		Type:   failure.Refused,
		When:   "a symbolic link is on the way to the file, and a link is never followed",
		Repair: "name the file the link points to, by its own path",
	}
	TwoNames = failure.Mode{
		Code:   "system.two-names",
		Type:   failure.Refused,
		When:   "the file has a second name, a hard link, which may be outside the folder: it is neither read nor written",
		Repair: "remove the other name, or copy the file so that it has one name, then run it again",
	}
	Moved = failure.Mode{
		Code:   "system.moved",
		Type:   failure.Refused,
		When:   "the folder the files are held below, held open since it was opened, can no longer be opened from itself: it was removed",
		Repair: "make the folder again, then run it again",
	}
	Changed = failure.Mode{
		Code:   "system.changed",
		Type:   failure.Refused,
		When:   "the file changed since it was read, and the change is kept",
		Repair: "run it again: the file is read again as it is now",
	}
	NotOwner = failure.Mode{
		Code:   "system.not-owner",
		Type:   failure.Refused,
		When:   "the file or its folder is not the owner's, and it is left as it is",
		Repair: "give the file and its folder back to their user, then run it again",
	}
	OpenFolder = failure.Mode{
		Code:   "system.open-folder",
		Type:   failure.Refused,
		When:   "others can write the folder of the file, so what is written there could be swapped",
		Repair: "take the right to write away from others with `chmod o-w <folder>`, then run it again",
	}
	TooLarge = failure.Mode{
		Code:   "system.too-large",
		Type:   failure.Refused,
		When:   "the file is past its bound, and it is not read",
		Repair: "make the file smaller, then run it again",
	}
	NotAFile = failure.Mode{
		Code:   "system.not-a-file",
		Type:   failure.Refused,
		When:   "the name holds no plain file: a folder, a pipe, a socket or a device",
		Repair: "name a plain file",
	}
	NoFolder = failure.Mode{
		Code:   "system.no-folder",
		Type:   failure.NotFound,
		When:   "a folder on the way to the file is not there, and a write makes no folder",
		Repair: "make the folder first, then run it again",
	}
	NoFile = failure.Mode{
		Code:   "system.no-file",
		Type:   failure.NotFound,
		When:   "no file has that name",
		Repair: "check the name",
	}
	Taken = failure.Mode{
		Code:   "system.taken",
		Type:   failure.Refused,
		When:   "something already has the name an archive lands at, and an archive lands only where nothing is",
		Repair: "remove what has the name, or land the archive at another one",
	}
	Hostile = failure.Mode{
		Code:   "system.hostile-archive",
		Type:   failure.Refused,
		When:   "the archive holds a link, an absolute or climbing name, an entry written twice, or an entry that is no plain file or folder, and nothing of it landed",
		Repair: "take the archive from its source again, or ask its author for one of plain files",
	}
	Overflowing = failure.Mode{
		Code:   "system.archive-too-large",
		Type:   failure.Refused,
		When:   "the archive is past its bound, in all, in one entry or in entries, and nothing of it landed",
		Repair: "take a smaller archive",
	}
	OtherDisk = failure.Mode{
		Code:   "system.other-disk",
		Type:   failure.Refused,
		When:   "a folder under the one named is on another disk, which an erase or a move never crosses, so nothing changed",
		Repair: "unmount or move what is mounted there yourself, then run it again",
	}
	Elsewhere = failure.Mode{
		Code:   "system.elsewhere",
		Type:   failure.Refused,
		When:   "what stands at the name is no link to what was said, so it was kept",
		Repair: "look at what stands there: it was put by another program or by hand, and stays until it is moved by hand",
	}
	Apart = failure.Mode{
		Code:   "system.apart",
		Type:   failure.Refused,
		When:   "the two names are not in one folder, and only the names of one folder trade places",
		Repair: "name two things of the same folder",
	}
	ReadOnly = failure.Mode{
		Code:   "system.read-only",
		Type:   failure.Refused,
		When:   "this machine is only read, and nothing is written there",
		Repair: "nothing to do here: the released Spwn writes on this machine",
	}
	NoProgram = failure.Mode{
		Code:   "system.no-program",
		Type:   failure.NotFound,
		When:   "the program is not an absolute path, nor a name on the path it is given",
		Repair: "install the program, or put its folder on the path it is run with",
	}
	Interrupted = failure.Mode{
		Code:   "system.interrupted",
		Type:   failure.Failed,
		When:   "the program was interrupted before it ended, and what it started ended with it",
		Repair: "run it again",
	}
	TooLoud = failure.Mode{
		Code:   "system.too-much-output",
		Type:   failure.Failed,
		When:   "the program said more than its bound, and it was ended with what it started",
		Repair: "ask it for less, or for its answer in a file",
	}
	NotMade = failure.Mode{
		Code:   "system.not-made",
		Type:   failure.Refused,
		When:   "the machine's record does not say Spwn made it, so nothing runs as root there and nothing was asked",
		Repair: "run the step on a machine Spwn made, or run it there yourself",
	}
	NoDoor = failure.Mode{
		Code:   "system.no-door",
		Type:   failure.Refused,
		When:   "the engine holds no door to the files of this machine: only the files of the Mac it runs on are reached",
		Repair: "run it on the machine itself, with its own Spwn",
	}
	RootRefused = failure.Mode{
		Code:   "system.root-refused",
		Type:   failure.Refused,
		When:   "the rights of an administrator were not given for the plan, so none of its steps ran",
		Repair: "plan again, and give the rights when the plan asks for them",
	}
	NotAdmin = failure.Mode{
		Code:   "system.not-admin",
		Type:   failure.Refused,
		When:   "a step claims to run as root, and no manifest of a plugin that says `needs: sudo` vouches for it, so nothing of its plan runs",
		Repair: "plan the step as the user, or install it through a plugin whose manifest says it needs the rights of an administrator",
	}
	Escalates = failure.Mode{
		Code:   "system.escalates",
		Type:   failure.Refused,
		When:   "a step that is no admin step runs a program that reaches root by itself, so nothing of its plan runs",
		Repair: "plan the step as an admin step of a plugin that says it needs the rights of an administrator, which runs it through the one port of root",
	}
	RootKept = failure.Mode{
		Code:   "system.root-kept",
		Type:   failure.Failed,
		When:   "the rights of an administrator given for the plan could not be given back at its end",
		Repair: "give them back yourself with `sudo -k` in a terminal",
	}
	Failed = failure.Mode{
		Code:   "system.failed",
		Type:   failure.Failed,
		When:   "the computer did not answer as expected",
		Repair: "run it again, and report the message above if it fails the same way",
	}
	Unsigned = failure.Mode{
		Code:   "system.unsigned",
		Type:   failure.Refused,
		When:   "the code is not signed, its signature does not hold under a strict check, or it names no team",
		Repair: "use a copy signed by its maker, as its release gives it",
	}
)
