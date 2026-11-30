package contract

import "spwn.sh/core/kernel/failure"

var (
	NotRunning = failure.Mode{
		Code:   "machine.not-running",
		Type:   failure.Refused,
		When:   "the machine is stopped, and only a running machine runs a command",
		Repair: "start it with `machines start <machine>`, then run it again",
	}
	BadPath = failure.Mode{
		Code:   "machine.bad-path",
		Type:   failure.Refused,
		When:   "a path of this Mac is outside your home, the home whole, a link, or under a folder whose name starts with a dot or Library at its top, where keys and the files of each Spwn live; or a path names no machine, nothing there, or a folder that holds a link, a device, or more than a copy carries",
		Repair: "copy a file or a folder of your home, like ~/Documents/report.pdf, to or from <machine>:<path>",
	}
	Exists = failure.Mode{
		Code:   "machine.exists",
		Type:   failure.Refused,
		When:   "a file or a folder is already at the destination, and a copy never writes over one unless it is asked",
		Repair: "name another destination, or copy again with --overwrite to replace it",
	}
	BadName = failure.Mode{
		Code:   "machine.bad-name",
		Type:   failure.Refused,
		When:   "the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first, nor `This Mac`",
		Repair: "name it like `dev` or `build-2`, or `This Mac` for the computer itself",
	}
	NoMachine = failure.Mode{
		Code:   "machine.no-machine",
		Type:   failure.NotFound,
		When:   "this host has no machine of that name",
		Repair: "run `machines list` to read the names",
	}
	AlreadyRunning = failure.Mode{
		Code:   "machine.already-running",
		Type:   failure.Refused,
		When:   "the machine is running, and a running machine cannot be started",
		Repair: "nothing to do: it is up, and `machines list` shows it",
	}
	Released = failure.Mode{
		Code:   "machine.released",
		Type:   failure.Refused,
		When:   "this machine is still run by the released Spwn",
		Repair: "do it from the released Spwn, which runs the machines of this Mac",
	}
	Unmarked = failure.Mode{
		Code:   "machine.unmarked",
		Type:   failure.Refused,
		When:   "the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed",
		Repair: "make the file ~/.config/spwn-next/own-machines in the account meant for the engine's own machines, never the one the released Spwn runs in, or set machines.hypervisor back to released",
	}
	ReleasedAnswers = failure.Mode{
		Code:   "machine.released-answers",
		Type:   failure.Refused,
		When:   "the released Spwn's engine answers on this Mac, and the engine never makes, starts or adopts a machine of its own while it does",
		Repair: "quit the released Spwn and stop its engine first, or do it from the released Spwn",
	}
	TwoMacs = failure.Mode{
		Code:   "machine.two-macs",
		Type:   failure.Refused,
		When:   "two machines running macOS already run on this Mac, and macOS runs two at most",
		Repair: "stop one of the two named, then start it again",
	}
	Running = failure.Mode{
		Code:   "machine.running",
		Type:   failure.Refused,
		When:   "the machine runs, and a running machine is not deleted: what it holds would be lost",
		Repair: "stop it with `machines stop <machine>`, then delete it",
	}
	Taken = failure.Mode{
		Code:   "machine.taken",
		Type:   failure.Refused,
		When:   "a machine of that name is there already, so none is made over it",
		Repair: "name the new machine another way, or delete the one there first",
	}
	NoImage = failure.Mode{
		Code:   "machine.no-image",
		Type:   failure.NotFound,
		When:   "this Mac has no image of that name to make the machine from",
		Repair: "name an image of this Mac",
	}
	BadSize = failure.Mode{
		Code:   "machine.bad-size",
		Type:   failure.Refused,
		When:   "a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes",
		Repair: "write it like `8G` or `256G`",
	}
	SmallDisk = failure.Mode{
		Code:   "machine.small-disk",
		Type:   failure.Refused,
		When:   "the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows",
		Repair: "ask for a disk at least as large as the one named",
	}
	Kept = failure.Mode{
		Code:   "machine.kept",
		Type:   failure.Refused,
		When:   "the machine named is kept, not a throwaway, and a cleanup deletes throwaways alone",
		Repair: "delete it by its name with `machines delete <machine> --confirm <machine>`, or name only throwaways",
	}
	BadMount = failure.Mode{
		Code:   "machine.bad-mount",
		Type:   failure.Refused,
		When:   "a folder to share is not a folder of your home named by its path from it: the home whole, a path that climbs, a link, a folder not there, a folder of keys, of the Mac's own data or of Spwn, or one above them, or two folders of one last name",
		Repair: "name a folder inside your home by its path from it, like `code/app`",
	}
	BadLines = failure.Mode{
		Code:   "machine.bad-lines",
		Type:   failure.Refused,
		When:   "the lines asked are not a whole number from 0 to 10000",
		Repair: "ask like `--lines 50`, or `--lines 0` for every line",
	}
	Unlocked = failure.Mode{
		Code:   "machine.unlocked",
		Type:   failure.Failed,
		When:   "the machine was not read locked down behind the Mac: it printed another host key than the one its first lockdown pinned, or its lockdown did not end, so it was stopped and never put on the network",
		Repair: "delete it with `machines delete <machine> --confirm <machine>`, then make it again",
	}
	NotMade = failure.Mode{
		Code:   "machine.not-made",
		Type:   failure.Refused,
		When:   "this Mac's engine did not make the machine, so its program is never written there",
		Repair: "nothing to do here: a machine made by hand, or run by the released Spwn, keeps the program it has",
	}
	Unpinned = failure.Mode{
		Code:   "machine.unpinned",
		Type:   failure.Refused,
		When:   "no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there",
		Repair: "start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again",
	}
	Unreached = failure.Mode{
		Code:   "machine.unreached",
		Type:   failure.Failed,
		When:   "this Mac's key could not be put in for the machine's user admin, the machine could not be reached under the host key pinned for it by that key, or a step of its program's update did not answer; a start that meets it stops the machine",
		Repair: "start the machine again with `machines start <machine>`; when it fails again, the words after its name say why",
	}
	Unverified = failure.Mode{
		Code:   "machine.unverified",
		Type:   failure.Failed,
		When:   "the program written in the machine does not have the sum of this build's, so it was taken away and replaced nothing",
		Repair: "start the machine again: the program is written again at its next start",
	}
	RolledBack = failure.Mode{
		Code:   "machine.rolled-back",
		Type:   failure.Failed,
		When:   "the new program did not answer its version in its place, so the program before is back in its place",
		Repair: "start the machine again; when it fails again, update Spwn on this Mac",
	}
	RollbackFailed = failure.Mode{
		Code:   "machine.rollback-failed",
		Type:   failure.Failed,
		When:   "the new program did not answer its version, and the program before could not be put back: it lies under the name after the colon",
		Repair: "put the program before back in its place by hand, from the name the sentence gives, then start the machine again",
	}
	BadCommand = failure.Mode{
		Code:   "machine.bad-command",
		Type:   failure.Refused,
		When:   "the command is empty, or a word of it holds a NUL, which no shell carries",
		Repair: "write the command after --, like `machines exec dev -- uname -a`",
	}
	Elsewhere = failure.Mode{
		Code:   "machine.elsewhere",
		Type:   failure.Refused,
		When:   "the machine is one of another Mac, whose machines trust that Mac's key alone, and no session crosses the link yet",
		Repair: "reach it from that Mac: run the same command there, with the machine's own name",
	}
	NoMac = failure.Mode{
		Code:   "machine.no-mac",
		Type:   failure.Refused,
		When:   "no Mac is paired under that name, so Spwn knows nowhere to reach",
		Repair: "list the paired Macs with `devices list`, then run it again with one of their names",
	}
	Unaddressed = failure.Mode{
		Code:   "machine.unaddressed",
		Type:   failure.Refused,
		When:   "the link does not know where that Mac is on the local network, or its hardware address, so nothing is sent to it",
		Repair: "wake or unlock that Mac at the Mac itself: Spwn learns where a paired Mac is once the link opens on the network",
	}
	BadWake = failure.Mode{
		Code:   "machine.bad-wake",
		Type:   failure.Refused,
		When:   "--no-packet sends nothing, so without --tell the command would do nothing at all",
		Repair: "add --tell to be told when the Mac answers again, or drop --no-packet to wake it",
	}
	HostFailed = failure.Mode{
		Code:   "machine.host-failed",
		Type:   failure.Failed,
		When:   "what runs the machines on this host did not answer as expected",
		Repair: "check that `machines list` answers, then run it again",
	}
)
