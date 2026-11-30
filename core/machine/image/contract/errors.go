package contract

import "spwn.sh/core/kernel/failure"

var (
	NoImage = failure.Mode{
		Code:   "image.no-image",
		Type:   failure.NotFound,
		When:   "this build knows no image of that name, or this Mac does not hold it",
		Repair: "name an image as `spwn images list` names it",
	}
	Running = failure.Mode{
		Code:   "image.running",
		Type:   failure.Refused,
		When:   "the image's own guest runs, so it is neither deleted nor fetched again",
		Repair: "stop what runs it, then ask again",
	}
	Released = failure.Mode{
		Code:   "image.released",
		Type:   failure.Refused,
		When:   "the images of this Mac are still the released Spwn's, so none is fetched or deleted here",
		Repair: "do it from the released Spwn, which keeps the images of this Mac",
	}
	NoRecipe = failure.Mode{
		Code:   "image.no-recipe",
		Type:   failure.Refused,
		When:   "the Machinefile makes no image: it cannot be read, it says no `vm.image.from` or a word of `vm` a build does not read, or its name is no image's",
		Repair: "name a Machinefile whose `vm.image.from` names the base its image starts from",
	}
	Unpinned = failure.Mode{
		Code:   "image.unpinned",
		Type:   failure.Refused,
		When:   "the base a Machinefile's `vm.image.from` names is no `<repository>@sha256:<digest>`, so nothing is fetched",
		Repair: "name the base by its digest, never by a tag that moves",
	}
	BuildFailed = failure.Mode{
		Code:   "image.build-failed",
		Type:   failure.Failed,
		When:   "a step of the build did not end, and it left no image, no build guest and no record of either",
		Repair: "read the cause, then build again",
	}
	HostFailed = failure.Mode{
		Code:   "image.host-failed",
		Type:   failure.Failed,
		When:   "the hypervisor or the memory of the engine could not be read or did not do what was asked",
		Repair: "read the cause, then ask again",
	}
)
