package contract

import "spwn.sh/core/kernel/failure"

var (
	NotRunning = failure.Mode{
		Code:   "machine.not-running",
		Type:   failure.Refused,
		When:   "the machine is stopped, and only a running machine runs a command",
		Repair: "start it with `machines start <machine>`, then run it again",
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
	HostFailed = failure.Mode{
		Code:   "machine.host-failed",
		Type:   failure.Failed,
		When:   "what runs the machines on this host did not answer as expected",
		Repair: "check that `machines list` answers, then run it again",
	}
)
