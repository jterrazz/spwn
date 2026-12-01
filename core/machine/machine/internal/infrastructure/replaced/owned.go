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

// value: a whole domain of jobs, as a bootout names it bare: every job of it goes, the released Spwn's among them.
var wholeDomain = regexp.MustCompile(`^(gui|user)/[0-9]+$`)

// invariant: a command the released Spwn owns the effect of: `tailscale` told to write its serve or funnel table, and
// `launchctl` told to stop, start, load or remove a job whose label, by name, by its domain path or by its plist, is
// one of the released Spwn's, or to boot out a whole domain. A program is known by its last name in any case, wherever
// it is found and whatever runs it: a word of the command that names one of the two is judged with the words after
// it, so a wrapper before it changes nothing, and a word that holds a script, a shell's `-c`, is judged word by word.
func Owns(command []string) bool {
	for at, word := range command {
		args := command[at+1:]
		switch strings.ToLower(filepath.Base(word)) {
		case "tailscale":
			if serves(args) {
				return true
			}
		case "launchctl":
			if acts(args) {
				return true
			}
		}
		if strings.ContainsAny(word, " \t\n;&|") && Owns(strings.FieldsFunc(word, func(r rune) bool { return strings.ContainsRune(" \t\n;&|", r) })) {
			return true
		}
	}
	return false
}

func serves(args []string) bool {
	at := slices.IndexFunc(args, func(arg string) bool { return slices.Contains(serving, arg) })
	return at >= 0 && (at+1 >= len(args) || !slices.Contains(reading, args[at+1]))
}

func acts(args []string) bool {
	if !slices.ContainsFunc(args, func(arg string) bool { return slices.Contains(acting, arg) }) {
		return false
	}
	return slices.Contains(args, "bootout") && slices.ContainsFunc(args, wholeDomain.MatchString) || slices.ContainsFunc(args, labelled)
}

func labelled(arg string) bool {
	label := strings.TrimSuffix(strings.ToLower(filepath.Base(arg)), ".plist")
	return label != notOwned && slices.ContainsFunc(Labels, func(prefix string) bool { return strings.HasPrefix(label, strings.ToLower(prefix)) })
}
