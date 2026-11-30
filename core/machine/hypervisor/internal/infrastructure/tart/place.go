package tart

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
)

// value: the release of `tart` this build places as the engine's own, the one the model of `specs/systems` answers
// as, and the sum of its archive as that release publishes it.
var Pinned = Release{
	URL: "https://github.com/cirruslabs/tart/releases/download/2.42.0/tart.tar.gz",
	Sum: "a95dda214b5f676298430d665a8174992e6b300dd20c653385b60481ae819ddf",
}

// value: a release of `tart`: where its archive is fetched, and the sha256 its bytes must have.
type Release struct {
	URL string
	Sum string
}

// value: the program that fetches the release, by its absolute path, and how much of it is taken: the archive of
// 2.42.0 is 22,983,178 bytes, and what it unpacks to is held to the bounds below.
const (
	fetcher    = "/usr/bin/curl"
	fetchBound = 32 << 20
)

var unpacked = system.Bounds{Most: 256 << 20, MostEach: 128 << 20, Entries: 512}

// invariant: the engine's own `tart` is placed only where nothing is. The pinned archive is fetched by the system's
// own `curl`, over https alone and handed no variable but the PATH of the system's folders, its sum is held to the one
// this build pins, and it is unpacked whole into the folder `tart` of the engine's folder of data, through the door of
// that folder, or nothing lands, and the sum of the program placed is recorded beside it, which every run is held to. A fetch that fails, or bytes of another sum, are `Unplaced`, and nothing is written.
func Install(ctx context.Context, runner system.Runner, files system.Files, release Release) error {
	ran, err := runner.Run(ctx, system.Command{
		Program: fetcher,
		Args:    []string{"--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", release.URL},
		Env:     []string{"PATH=" + programs},
		Most:    fetchBound,
	})
	switch {
	case err != nil:
		return contract.Unplaced.Because(release.URL, err)
	case ran.Exit != 0:
		return contract.Unplaced.Because(release.URL, errors.New(ran.Errors))
	}
	archive := []byte(ran.Output)
	summed := sha256.Sum256(archive)
	if got := hex.EncodeToString(summed[:]); got != release.Sum {
		return contract.Unplaced.Of(fmt.Sprintf("%s: its sum is %s, and this build pins %s", release.URL, got, release.Sum))
	}
	if err := files.Unpack(ctx, archive, "tart", unpacked); err != nil {
		return contract.Unplaced.Because(release.URL, err)
	}
	placed, err := files.Read(ctx, programName, programBound)
	if err != nil {
		return contract.Unplaced.Because(release.URL, err)
	}
	program := sha256.Sum256(placed.Bytes)
	if err := files.Write(ctx, sumName, []byte(hex.EncodeToString(program[:])), 0o600, system.Seen{}); err != nil {
		return contract.Unplaced.Because(release.URL, err)
	}
	return nil
}
