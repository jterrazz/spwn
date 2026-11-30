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

// value: what an erase takes: one plugin's, named by the plugin.
type PluginInput struct {
	Plugin string `json:"plugin" call:"argument" help:"the plugin whose data is erased"`
}

// value: what an erase took: the folders of the plugin that went, by their path from the home.
type Erased struct {
	Machine string   `json:"machine"`
	Plugin  string   `json:"plugin"`
	Erased  []string `json:"erased"`
}

var Erase = extension.Declaration[PluginInput, Erased]{
	Name:    "storage.erase",
	Summary: "Erase what one plugin keeps in the home of This Mac, back to nothing, once its name is typed again.",
	Example: "storage erase 'This Mac' npm --confirm npm",
	Errors:  []extension.Mode{NoData, Linked, Homeless, NotErased},
	Confirm: func(in PluginInput) extension.Action {
		return extension.Action{Consequence: "what " + in.Plugin + " keeps in the home, which nothing rebuilds: " + Listed(in.Plugin)}
	},
	Names: "plugin",
}

// value: what a move takes: the folder one plugin left, named by the plugin.
type LeftInput struct {
	Plugin string `json:"plugin" call:"argument" help:"the plugin whose folder is moved"`
}

// value: what a move did: the folder the plugin left, and where it landed, each by its path from the home.
type Moved struct {
	Machine string `json:"machine"`
	Plugin  string `json:"plugin"`
	From    string `json:"from"`
	To      string `json:"to"`
}

var Move = extension.Declaration[LeftInput, Moved]{
	Name:    "storage.move",
	Summary: "Move the folder a plugin left in the home of This Mac to where its tool says it keeps it now, once its name is typed again.",
	Example: "storage move 'This Mac' npm --confirm npm",
	Errors:  []extension.Mode{NotLeft, Linked, Homeless, Unsaid, Held, NotMoved},
	Confirm: func(in LeftInput) extension.Action {
		return extension.Action{Consequence: "the folder " + in.Plugin + " left in the home, each file copied, checked and only then removed: " + Moving(in.Plugin)}
	},
	Names: "plugin",
}

var (
	NotLeft = extension.Mode{
		Code:   "storage.not-misplaced",
		Type:   extension.NotFound,
		When:   "the plugin left no folder in the home that its tool now keeps elsewhere",
		Repair: "set where the tool keeps its folder in its own settings first, then run it again",
	}
	Unsaid = extension.Mode{
		Code:   "storage.unsaid",
		Type:   extension.Failed,
		When:   "the tool's settings do not say where it keeps its folder now as a path below the home, so nothing moved",
		Repair: "set the place in the tool's settings as a path below the home, then run it again",
	}
	Held = extension.Mode{
		Code:   "storage.held",
		Type:   extension.Refused,
		When:   "something is already where the tool keeps its folder now, which a move never replaces, so nothing moved",
		Repair: "move or erase what is there yourself, then run it again",
	}
	NotMoved = extension.Mode{
		Code:   "storage.not-moved",
		Type:   extension.Failed,
		When:   "the folder could not be moved whole, and what did not land is still where it was",
		Repair: "check the free space and what holds the folder, then run it again",
	}
	NoData = extension.Mode{
		Code:   "storage.no-data",
		Type:   extension.NotFound,
		When:   "the plugin keeps nothing in the home that an erase takes",
		Repair: "name a plugin whose data the Storage page shows",
	}
	Linked = extension.Mode{
		Code:   "storage.linked",
		Type:   extension.Refused,
		When:   "a folder the erase or the move takes, or one on its way, is a link, which may lead out of the home, so nothing changed",
		Repair: "remove the link yourself, then run it again",
	}
	Homeless = extension.Mode{
		Code:   "storage.no-home",
		Type:   extension.Refused,
		When:   "the files of a home are erased and moved on This Mac alone",
		Repair: "run it for This Mac",
	}
	NotErased = extension.Mode{
		Code:   "storage.not-erased",
		Type:   extension.Failed,
		When:   "the folder could not be erased whole",
		Repair: "check what holds it, then run it again",
	}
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
