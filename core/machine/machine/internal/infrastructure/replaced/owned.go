package replaced

import (
	"path/filepath"
	"slices"
	"strings"
)

// value: the launch labels the released Spwn holds as its own: every label under its two bundles, but this program's.
var (
	ownedPrefixes = []string{"com.jterrazz.station.", "com.jterrazz.spwn."}
	notOwned      = "com.jterrazz.spwn.next"
)

// value: what `launchctl` is told that stops, unloads or removes a job.
var unloading = []string{"bootout", "unload", "remove", "disable", "kill", "stop"}

// value: what `tailscale` is told that writes the serve table of the Mac, which the released Spwn shares.
var serving = []string{"serve", "funnel"}

// invariant: a command the released Spwn owns the effect of, run on This Mac: `tailscale` told to serve or funnel,
// and `launchctl` told to stop, unload or remove a job whose label, by name, by its domain path or by its plist, is
// one of the released Spwn's. Each program is known by its last name, wherever it is found.
func Owns(command []string) bool {
	if len(command) == 0 {
		return false
	}
	args := command[1:]
	switch filepath.Base(command[0]) {
	case "tailscale":
		return slices.ContainsFunc(args, func(arg string) bool { return slices.Contains(serving, arg) })
	case "launchctl":
		return slices.ContainsFunc(args, func(arg string) bool { return slices.Contains(unloading, arg) }) && slices.ContainsFunc(args, labelled)
	}
	return false
}

func labelled(arg string) bool {
	label := strings.TrimSuffix(filepath.Base(arg), ".plist")
	return label != notOwned && slices.ContainsFunc(ownedPrefixes, func(prefix string) bool { return strings.HasPrefix(label, prefix) })
}
