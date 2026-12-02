package domain

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"maps"
	"path"
	"regexp"
	"slices"
	"strings"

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

// value: what this Mac holds of an image, as the engine's memory keeps it: the source it was fetched from and when,
// and for an image built here, the Machinefile it was built from, the digest of that file as it was read, and the
// system its guest runs.
type Held struct {
	Source      string
	Fetched     string
	Machinefile string
	Recipe      string
	System      string
}

// value: the key of a Machinefile an image is built from, and the two words of it a build reads, as the Machinefile
// of the released Spwn says them: `vm.image.from`, the base its disk starts from, and `vm.image.bake`, the plugins
// installed in it, by their Library names.
const Key = "vm"

// value: the document under `vm`, as far as this build reads it.
type Machine struct {
	Image struct {
		From string   `json:"from"`
		Bake []string `json:"bake,omitempty"`
	} `json:"image"`
}

// value: the words of `vm` the released Spwn read and a Machinefile no longer says, each with what says it now: a
// machine's size, its lifetime and its network are given when it is made, never baked into its image.
var Retired = map[string]string{
	"resources": "vm.resources is no word of a Machinefile: a machine's processors, memory and disk are its template's, or `machines create --cpus <n> --memory <size> --disk <size>`",
	"lifetime":  "vm.lifetime is no word of a Machinefile: a throwaway machine is made with `machines create --ephemeral`, and one made without it is kept",
	"network":   "vm.network is no word of a Machinefile: a machine's network is `machines create --network nat|bridged`",
}

// invariant: a document under `vm` is read whole: a word of it this build does not read is refused, never skipped,
// since a machine built without what its file names is the product lying; a word the released Spwn read is refused
// with what says it now, the first of them by its name.
func Read(document json.RawMessage) (Machine, error) {
	var words map[string]json.RawMessage
	if err := json.Unmarshal(document, &words); err == nil {
		for _, word := range slices.Sorted(maps.Keys(words)) {
			if said, retired := Retired[word]; retired {
				return Machine{}, errors.New(said)
			}
		}
	}
	var vm Machine
	decoder := json.NewDecoder(bytes.NewReader(document))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&vm); err != nil {
		return Machine{}, err
	}
	return vm, nil
}

// invariant: a machine made from an image built here is locked down exactly as one made from an image of its system
// fetched: one running macOS before it reaches the network, as `Fetched` says of macOS, and one running Linux, whose
// base's own login its build locked, started behind the Mac. A built image whose system its record does not say yet,
// its build not ended, declares nothing a start may trust, and is refused.
func Locks(name string, held Held) (bool, error) {
	switch held.System {
	case "macos":
		return true, nil
	case "linux":
		return false, nil
	}
	return false, contract.BuildFailed.Of(name + ": its build has not ended, so no machine made from it is started")
}

// value: an image built here, as this build knows it: by its record alone, since no build of the program pins it.
func Built(name string, held Held) Known {
	return Known{Name: name, System: held.System, Source: held.Source}
}

// value: an image to build: its name, the Machinefile it is built from, the base that file pins, and the digest of
// the file as it was read, its chain resolved.
type Recipe struct {
	Name        string
	Machinefile string
	Base        string
	Digest      string
}

// value: the guest an image is built in, a machine of the engine's making while the build runs.
func (r Recipe) Guest() string {
	return "build-" + r.Name
}

var named = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,56}$`)

// invariant: an image built from a Machinefile is named after the file, without its extension, as an image of the
// released Spwn is; a file whose name is no image's, or is the name of an image this build fetches, makes none. A file that
// says no `vm.image.from` makes none either; the base it names is pinned by the hypervisor's own rule, never here.
func RecipeOf(file string, vm json.RawMessage, digest string) (Recipe, error) {
	name := strings.TrimSuffix(path.Base(file), path.Ext(file))
	switch {
	case !named.MatchString(name):
		return Recipe{}, contract.NoRecipe.Of(file + ": " + name + " is no image's name, small letters, digits and dashes, at most 57")
	case slices.ContainsFunc(Fetched, func(k Known) bool { return k.Name == name }):
		return Recipe{}, contract.NoRecipe.Of(file + ": " + name + " is an image this build fetches")
	case vm == nil:
		return Recipe{}, contract.NoRecipe.Of(file + ": it says no vm.image.from")
	}
	read, err := Read(vm)
	if err != nil {
		return Recipe{}, contract.NoRecipe.Because(file, err)
	}
	if read.Image.From == "" {
		return Recipe{}, contract.NoRecipe.Of(file + ": it says no vm.image.from")
	}
	return Recipe{Name: name, Machinefile: file, Base: read.Image.From, Digest: digest}, nil
}

// value: the digest of a Machinefile as its chain resolves it, key by key in the order of their names: what a bare
// build compares to the digest an image was built from.
func Digest(resolved map[string]json.RawMessage) string {
	sum := sha256.New()
	for _, key := range slices.Sorted(maps.Keys(resolved)) {
		sum.Write([]byte(key))
		sum.Write([]byte{0})
		sum.Write(resolved[key])
		sum.Write([]byte{0})
	}
	return "sha256:" + hex.EncodeToString(sum.Sum(nil))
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
