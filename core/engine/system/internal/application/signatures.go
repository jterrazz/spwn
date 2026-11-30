package application

import (
	"context"
	"path/filepath"
	"regexp"
	"strings"

	"spwn.sh/core/engine/system/contract"
)

// value: the one `codesign` of macOS, by its absolute path, never one found on a PATH.
const codesign = "/usr/bin/codesign"

// value: a team as Apple names it: ten letters or digits.
var team = regexp.MustCompile(`^[A-Z0-9]{10}$`)

// value: codesign run through the door.
type Codesign struct {
	Runner contract.Runner
}

// invariant: the code is verified with `--verify --strict` before anything of it is read, and its team is the one
// line `TeamIdentifier=` its display writes, which must be a team of ten letters or digits; `not set`, no line or two
// lines are no team. A path that is not absolute and clean is refused before anything runs, so no path is ever read
// as an option.
func (c Codesign) Team(ctx context.Context, path string) (string, error) {
	if !filepath.IsAbs(path) || filepath.Clean(path) != path {
		return "", contract.Unsigned.Of(path + ": not an absolute and clean path")
	}
	verified, err := c.Runner.Run(ctx, contract.Command{Program: codesign, Args: []string{"--verify", "--strict", path}, Env: []string{}, Most: 64 << 10})
	switch {
	case err != nil:
		return "", err
	case verified.Exit != 0:
		return "", contract.Unsigned.Of(path + ": " + strings.TrimSpace(verified.Errors+" "+verified.Output))
	}
	shown, err := c.Runner.Run(ctx, contract.Command{Program: codesign, Args: []string{"--display", "--verbose=2", path}, Env: []string{}, Most: 64 << 10})
	switch {
	case err != nil:
		return "", err
	case shown.Exit != 0:
		return "", contract.Unsigned.Of(path + ": " + strings.TrimSpace(shown.Errors+" "+shown.Output))
	}
	var named []string
	for _, line := range strings.Split(shown.Errors+"\n"+shown.Output, "\n") {
		if said, found := strings.CutPrefix(strings.TrimSpace(line), "TeamIdentifier="); found {
			named = append(named, said)
		}
	}
	if len(named) != 1 || !team.MatchString(named[0]) {
		return "", contract.Unsigned.Of(path + ": it names no team")
	}
	return named[0], nil
}
