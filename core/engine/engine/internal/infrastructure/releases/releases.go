package releases

import (
	"context"
	"encoding/json"
	"runtime"
	"strconv"
	"strings"

	"spwn.sh/core/engine/engine/contract"
	"spwn.sh/core/engine/engine/internal/application/gateway"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/configuration"
)

// value: where the releases of Spwn are listed, and the names of the two files each release carries for this
// computer: the archive of the app, and the sums of every archive.
const (
	listed = "https://api.github.com/repos/jterrazz/spwn/releases?per_page=30"
	sums   = "checksums.txt"
)

// value: the page of releases on GitHub, read by `curl` through the one door, over HTTPS alone.
type GitHub struct {
	Mac system.Runner
}

type release struct {
	Tag        string  `json:"tag_name"`
	Draft      bool    `json:"draft"`
	Prerelease bool    `json:"prerelease"`
	Assets     []asset `json:"assets"`
}

type asset struct {
	Name string `json:"name"`
	URL  string `json:"browser_download_url"`
}

// value: the name of the archive of the app for this computer.
func archive() string {
	return configuration.Program + "_" + runtime.GOOS + "_" + runtime.GOARCH + ".tar.gz"
}

// invariant: the newest release of the line is the first the page lists that is no draft, and no pre-release on the
// stable line, and that carries the archive for this computer and its sums; the sum is the one its sums name for the
// archive, and a release with none is no release of the line.
func (g GitHub) Latest(ctx context.Context, channel string) (gateway.Release, error) {
	page, err := g.fetched(ctx, listed, 4<<20)
	if err != nil {
		return gateway.Release{}, err
	}
	var all []release
	if err := json.Unmarshal(page, &all); err != nil {
		return gateway.Release{}, contract.ReleasesUnread.Because("the page of releases", err)
	}
	for _, one := range all {
		if one.Draft || (one.Prerelease && channel != "beta") {
			continue
		}
		var app, summed string
		for _, carried := range one.Assets {
			switch carried.Name {
			case archive():
				app = carried.URL
			case sums:
				summed = carried.URL
			}
		}
		if app == "" || summed == "" {
			continue
		}
		listing, err := g.fetched(ctx, summed, 1<<20)
		if err != nil {
			return gateway.Release{}, err
		}
		for _, line := range strings.Split(string(listing), "\n") {
			if fields := strings.Fields(line); len(fields) == 2 && fields[1] == archive() {
				return gateway.Release{Version: one.Tag, Archive: app, Sum: fields[0]}, nil
			}
		}
	}
	return gateway.Release{}, contract.ReleasesUnread.Of("no release of the " + channel + " line carries " + archive())
}

func (g GitHub) Fetch(ctx context.Context, release gateway.Release, most int) ([]byte, error) {
	return g.fetched(ctx, release.Archive, most)
}

// invariant: one address is fetched over HTTPS alone, its redirections included, with no file of the computer read
// or written, and never past most bytes; a context done is said as the context's error.
func (g GitHub) fetched(ctx context.Context, address string, most int) ([]byte, error) {
	ran, err := g.Mac.Run(ctx, system.Command{
		Program: "curl",
		Args:    []string{"--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", "--max-time", "600", "--max-filesize", strconv.Itoa(most), "--", address},
		Env:     []string{"PATH=/usr/bin:/bin"},
		Most:    most + 64<<10,
	})
	switch {
	case ctx.Err() != nil:
		return nil, ctx.Err()
	case err != nil:
		return nil, err
	case ran.Exit != 0:
		return nil, contract.ReleasesUnread.Of(address + ": " + strings.TrimSpace(ran.Errors))
	}
	return []byte(ran.Output), nil
}
