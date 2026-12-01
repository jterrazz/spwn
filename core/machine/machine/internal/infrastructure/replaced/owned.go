package replaced

import (
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

// value: the one label under the openings of `Labels` that is this program's, never the released Spwn's.
const notOwned = "com.jterrazz.spwn.next"

// value: what `launchctl` is told that stops, starts, loads, unloads or removes a job.
var acting = []string{"bootout", "bootstrap", "unload", "load", "remove", "disable", "enable", "kill", "stop", "start", "kickstart"}

// value: what `tailscale` is told that reaches the serve table of the Mac, which the released Spwn shares.
var serving = []string{"serve", "funnel"}

// value: what follows `serve` or `funnel` and only reads the table.
var reading = []string{"status", "get-config"}

// value: the shells whose `-c` runs the words after it.
var shells = []string{"sh", "bash", "zsh", "dash"}

// value: a whole domain of jobs, as a bootout names it bare: every job of it goes, the released Spwn's among them.
var wholeDomain = regexp.MustCompile(`^(gui|user)/[0-9]+$`)

// invariant: a command the released Spwn owns the effect of: `tailscale` told to write its serve or funnel table, and
// `launchctl` told to stop, start, load or remove a job whose label, by name, by its domain path or by its plist, is
// one of the released Spwn's, or to boot out a whole domain. A program is known by its last name in any case, wherever
// it is found, and through `env`, `sudo` or a shell's `-c`.
func Owns(command []string) bool {
	command = unwrapped(command)
	if len(command) == 0 {
		return false
	}
	args := command[1:]
	switch strings.ToLower(filepath.Base(command[0])) {
	case "tailscale":
		at := slices.IndexFunc(args, func(arg string) bool { return slices.Contains(serving, arg) })
		return at >= 0 && (at+1 >= len(args) || !slices.Contains(reading, args[at+1]))
	case "launchctl":
		if !slices.ContainsFunc(args, func(arg string) bool { return slices.Contains(acting, arg) }) {
			return false
		}
		bare := slices.Contains(args, "bootout") && slices.ContainsFunc(args, wholeDomain.MatchString)
		return bare || slices.ContainsFunc(args, labelled)
	}
	return false
}

// value: the command a wrapper runs: past `env` and its settings, past `sudo` and its flags, and the words of a shell's
// `-c`, each unwrapped again.
func unwrapped(command []string) []string {
	for len(command) > 0 {
		name := strings.ToLower(filepath.Base(command[0]))
		switch {
		case name == "env":
			command = command[1:]
			for len(command) > 0 && (strings.HasPrefix(command[0], "-") || strings.Contains(command[0], "=")) {
				if command[0] == "-u" && len(command) > 1 {
					command = command[1:]
				}
				command = command[1:]
			}
		case name == "sudo":
			command = command[1:]
			for len(command) > 0 && strings.HasPrefix(command[0], "-") {
				if slices.Contains([]string{"-u", "-g", "-h", "-p", "-C"}, command[0]) && len(command) > 1 {
					command = command[1:]
				}
				command = command[1:]
			}
		case slices.Contains(shells, name):
			at := slices.Index(command, "-c")
			if at < 0 || at+1 >= len(command) {
				return command
			}
			command = strings.Fields(command[at+1])
		default:
			return command
		}
	}
	return command
}

func labelled(arg string) bool {
	label := strings.TrimSuffix(strings.ToLower(filepath.Base(arg)), ".plist")
	return label != notOwned && slices.ContainsFunc(Labels, func(prefix string) bool { return strings.HasPrefix(label, strings.ToLower(prefix)) })
}
