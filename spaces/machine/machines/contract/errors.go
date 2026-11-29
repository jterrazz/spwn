package contract

import "spwn.sh/core/failure"

var (
	BadName = failure.Mode{
		Code:   "machines.bad-name",
		Type:   failure.Refused,
		When:   "the machine's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first",
		Repair: "name it like `dev` or `build-2`",
	}
	NoMachine = failure.Mode{
		Code:   "machines.no-machine",
		Type:   failure.NotFound,
		When:   "this host has no machine of that name",
		Repair: "run `machines list` to read the names",
	}
	AlreadyRunning = failure.Mode{
		Code:   "machines.already-running",
		Type:   failure.Refused,
		When:   "the machine is running, and a running machine cannot be started",
		Repair: "nothing to do: it is up, and `machines list` shows it",
	}
	HostFailed = failure.Mode{
		Code:   "machines.host-failed",
		Type:   failure.Failed,
		When:   "what runs the machines on this host did not answer as expected",
		Repair: "check that `machines list` answers, then run it again",
	}
)
