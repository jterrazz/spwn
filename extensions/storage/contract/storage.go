package contract

import "spwn.sh/core/extension"

// value: what a machine keeps, in megabytes: its own disk, the images the host keeps for it, what of its home its
// tools rebuild, each folder by the plugin it is the cache of, and the folders of those that were not sized, and why.
type Usage struct {
	Machine string        `json:"machine"`
	Used    int           `json:"used"`
	Free    int           `json:"free"`
	Images  int           `json:"images"`
	Rebuilt []Rebuildable `json:"rebuilt"`
	Unread  []Unread      `json:"unread"`
}

// value: one folder of a machine's home its tool rebuilds that was not sized, by its path from the home, and why.
type Unread struct {
	Folder string `json:"folder"`
	Why    string `json:"why"`
}

// value: why a folder was not sized, one of two words: the machine could not read it, or sizing it took longer than
// the bound.
const (
	CouldNotRead = "unreadable"
	TooSlow      = "too-slow"
)

// value: one folder of a machine's home its tool rebuilds: the plugin it is the cache of, what goes when it is freed,
// and the megabytes it holds. A folder that is not there is no row.
type Rebuildable struct {
	Plugin string `json:"plugin"`
	Goes   string `json:"goes"`
	Size   int    `json:"size"`
}

type Freed struct {
	Machine string `json:"machine"`
	Free    int    `json:"free"`
}

// value: what the key `storage` of a Machinefile declares: the megabytes a machine keeps free.
type Wanted struct {
	Free int `json:"free"`
}

// value: how the program runs this extension: its section of the configuration, set by the file of the project or
// by `SPWN_STORAGE_IMAGES` and `SPWN_STORAGE_NEARLY_FULL`. It is not what a machine keeps free: that is the key.
type Configuration struct {
	Images     string `json:"images" default:".spwn/images" help:"the folder of this host that keeps the images of its machines"`
	NearlyFull int    `json:"nearly-full" default:"10" help:"the percentage of a disk that must stay free before it is said nearly full"`
}

type NoInput struct{}

var UsageOf = extension.Declaration[NoInput, Usage]{
	Name:    "storage.show",
	Summary: "Read what a machine's disk holds and has free, what its tools can rebuild, and what the host keeps of its images.",
	Example: "storage show dev",
	Errors:  []extension.Mode{Unreadable},
}

var Free = extension.Declaration[NoInput, Freed]{
	Name:    "storage.free",
	Summary: "Free what a machine can rebuild, and answer what is free after.",
	Example: "storage free dev --yes",
	Errors:  []extension.Mode{Unreadable, NotFreed},
	Confirm: func(NoInput) extension.Action {
		return extension.Action{Consequence: "the caches of the machine, which its tools rebuild at their next run"}
	},
}

var (
	Unreadable = extension.Mode{
		Code:   "storage.unreadable",
		Type:   extension.Failed,
		When:   "the disk of the machine, or the folder of its images, could not be read",
		Repair: "check that the machine is running, then run it again",
	}
	NotFreed = extension.Mode{
		Code:   "storage.not-freed",
		Type:   extension.Failed,
		When:   "the machine did not let its caches go",
		Repair: "check what holds them on the machine, then run it again",
	}
)
