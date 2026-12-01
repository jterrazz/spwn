package contract

import (
	"slices"
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	machinefiles "spwn.sh/core/machine/machinefile/contract"
)

// value: one image this build knows, as this Mac holds it: its name, the system its machines run, where it is
// fetched from, pinned by its digest, and whether it is here.
type Image struct {
	Name   string `json:"name"`
	System string `json:"system"`
	Source string `json:"source"`
	State  string `json:"state"`
	// value: when it was fetched, in UTC; left out when it is not here.
	Fetched string `json:"fetched,omitempty"`
}

// value: the states of an image on this Mac: held at the digest this build pins, not held, or held at another.
const (
	Here   = "here"
	Absent = "absent"
	Older  = "older"
)

type Images struct {
	Images []Image `json:"images"`
}

type NoInput struct{}

type ImageInput struct {
	Image string `json:"image" call:"argument" help:"the image"`
}

type UpdateInput struct {
	Image string `json:"image" call:"argument,optional" help:"the image to fetch; every image this Mac holds when left out"`
}

type Updated struct {
	Fetched []string `json:"fetched"`
	Current []string `json:"current"`
}

type BuildInput struct {
	Machinefiles string `json:"machinefile" call:"words" help:"the Machinefiles to build the images of, by their Library names or their paths in the project, separated by spaces; every image built before whose guest is gone or whose Machinefile changed when left out"`
}

type Built struct {
	Built   []string `json:"built"`
	Current []string `json:"current"`
}

type Deleted struct {
	Name string `json:"name"`
}

var List = call.Declaration[NoInput, Images]{
	Name:    "images.list",
	Summary: "List the images this build knows, each with whether this Mac holds it.",
	Example: "images list",
	Errors:  []failure.Mode{Released, HostFailed},
	Far:     true,
}

var Show = call.Declaration[ImageInput, Image]{
	Name:    "images.show",
	Summary: "Read one image: its system, its source pinned by digest, and whether this Mac holds it.",
	Example: "images show macos",
	Errors:  []failure.Mode{NoImage, Released, HostFailed},
	Far:     true,
}

var Update = call.Declaration[UpdateInput, Updated]{
	Name:    "images.update",
	Summary: "Fetch the image named, or each one this Mac holds, by the digest this build pins, unless held at it already.",
	Example: "images update macos",
	Errors:  []failure.Mode{NoImage, Running, Released, HostFailed},
	Far:     true,
}

var Build = call.Declaration[BuildInput, Built]{
	Name:    "images.build",
	Summary: "Build the image a Machinefile declares, from the base its `vm.image.from` pins by digest; bare, every image built before whose guest is gone or whose Machinefile changed. Asks nothing.",
	Example: "images build machines/development-linux.yaml",
	Errors:  []failure.Mode{NoRecipe, Unpinned, BuildFailed, Running, Released, HostFailed},
	Far:     true,
	Here: func(in BuildInput) bool {
		return slices.ContainsFunc(strings.Fields(in.Machinefiles), func(word string) bool { return !machinefiles.LibraryName(word) })
	},
}

var Delete = call.Declaration[ImageInput, Deleted]{
	Name:    "images.delete",
	Summary: "Delete an image from this Mac; the machines made from it keep their own disks.",
	Example: "images delete macos --confirm macos",
	Errors:  []failure.Mode{NoImage, Running, Released, HostFailed},
	Far:     true,
	Confirm: func(in ImageInput) confirmation.Action {
		return confirmation.Action{Consequence: "the image " + in.Image + ", until it is fetched again"}
	},
	Names: "image",
}
