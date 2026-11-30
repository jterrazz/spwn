package domain

import (
	"slices"

	"spwn.sh/core/machine/image/contract"
)

// value: an image this build knows: its name, which is also the name of its guest on this Mac, the system its
// machines run, the source it is fetched from, pinned by digest, and whether a machine made from it is locked down
// before it reaches the network.
type Known struct {
	Name     string
	System   string
	Source   string
	Lockdown bool
}

// invariant: an image fetched from a third party names its source by digest, and the digest moves only by a commit
// (docs/decisions, "An image fetched from a third party is pinned by digest"). A machine made from a macOS image
// fetched so is locked down before it reaches the network.
var Fetched = []Known{
	{Name: "macos", System: "macos", Source: "ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd", Lockdown: true},
}

// value: what this Mac holds of an image, as the engine's memory keeps it: the source it was fetched from and when.
type Held struct {
	Source  string
	Fetched string
}

// value: the image of that name among the ones this build knows; none is `contract.NoImage`.
func Find(known []Known, name string) (Known, error) {
	at := slices.IndexFunc(known, func(k Known) bool { return k.Name == name })
	if at < 0 {
		return Known{}, contract.NoImage.Of(name)
	}
	return known[at], nil
}

// value: an image as this Mac holds it: here at the pinned digest, older at another, absent when it holds none.
func Shown(image Known, held Held, there bool) contract.Image {
	shown := contract.Image{Name: image.Name, System: image.System, Source: image.Source, State: contract.Absent}
	if !there {
		return shown
	}
	shown.State, shown.Fetched = contract.Here, held.Fetched
	if held.Source != image.Source {
		shown.State = contract.Older
	}
	return shown
}
