package contract

import "spwn.sh/core/kernel/failure"

var (
	Missing = failure.Mode{
		Code:   "hypervisor.missing",
		Type:   failure.NotFound,
		When:   "the hypervisor has no guest of that name",
		Repair: "name a guest of this Mac, as `spwn machines list` names it",
	}
	Unlocked = failure.Mode{
		Code:   "hypervisor.unlocked",
		Type:   failure.Failed,
		When:   "the guest was not read locked down behind the Mac, so it was stopped and never put on the network",
		Repair: "start it again; if it fails again, delete it and create it from its image",
	}
	Unaddressed = failure.Mode{
		Code:   "hypervisor.unaddressed",
		Type:   failure.Failed,
		When:   "the guest behind the Mac leased no address, so its lockdown could not run and it was stopped",
		Repair: "start it again; if it leases no address again, delete it and create it from its image",
	}
	Unbridged = failure.Mode{
		Code:   "hypervisor.unbridged",
		Type:   failure.Refused,
		When:   "the Mac has no default network interface to put the guest onto",
		Repair: "connect the Mac to a network, then start the guest again",
	}
	Unstopped = failure.Mode{
		Code:   "hypervisor.unstopped",
		Type:   failure.Failed,
		When:   "the hypervisor still runs the guest after it was asked to stop it",
		Repair: "stop it again; if it still runs, quit Spwn, which stops what it runs",
	}
	Unguarded = failure.Mode{
		Code:   "hypervisor.unguarded",
		Type:   failure.Refused,
		When:   "a guest was asked onto the network with no lockdown to run on it",
		Repair: "start it behind the Mac, or from an image that declares its default login",
	}
	Running = failure.Mode{
		Code:   "hypervisor.running",
		Type:   failure.Refused,
		When:   "the guest runs, so it is not deleted",
		Repair: "stop it, then delete it",
	}
	Halted = failure.Mode{
		Code:   "hypervisor.halted",
		Type:   failure.Refused,
		When:   "the guest does not run, so no command runs in it",
		Repair: "start it, then run the command again",
	}
	TartMissing = failure.Mode{
		Code:   "hypervisor.tart-missing",
		Type:   failure.NotFound,
		When:   "the engine's own tart is not in its folder of data, so no machine of its own is run or listed",
		Repair: "install Spwn again, which places its own tart, then open it again",
	}
	TartUntrusted = failure.Mode{
		Code:   "hypervisor.tart-untrusted",
		Type:   failure.Refused,
		When:   "the engine's own tart is not a program of this system that only the engine's account can change, or not the file the engine read, so it is never run",
		Repair: "install Spwn again, which places its own tart, then open it again",
	}
	Taken = failure.Mode{
		Code:   "hypervisor.taken",
		Type:   failure.Refused,
		When:   "a guest of that name is there already, so none is made over it",
		Repair: "name the new machine another way, or delete the one there first",
	}
	Unplaced = failure.Mode{
		Code:   "hypervisor.tart-unplaced",
		Type:   failure.Failed,
		When:   "the engine's own tart could not be placed in its folder of data: its release was not fetched, or its bytes are not the ones this build pins",
		Repair: "check that this Mac reaches github.com, then open Spwn again; nothing was placed",
	}
	Unpinned = failure.Mode{
		Code:   "hypervisor.unpinned",
		Type:   failure.Refused,
		When:   "an image of a registry was not named by its digest, so a tag that moves could change what is fetched; nothing was fetched",
		Repair: "name the image as <repository>@sha256:<digest>",
	}
	Unshared = failure.Mode{
		Code:   "hypervisor.unshared",
		Type:   failure.Refused,
		When:   "a folder handed to a guest is not an absolute clean path, or holds a colon or a comma the hypervisor reads as its own, so nothing was booted",
		Repair: "share a folder whose path is absolute, clean, and has no colon nor comma",
	}
	Unbooted = failure.Mode{
		Code:   "hypervisor.unbooted",
		Type:   failure.Failed,
		When:   "the hypervisor could not boot the guest",
		Repair: "read the cause, then start it again",
	}
)
