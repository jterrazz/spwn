package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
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
