package root

import (
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/core/engine/system/contract"
)

// value: the program a host reaches root by, at the path macOS ships it, never one found on a path.
const program = "/usr/bin/sudo"

// value: the programs that reach root by themselves, which only an admin step runs, and only through this port.
var escalating = []string{"sudo", "doas", "pkexec", "su", "osascript"}

// invariant: a program is judged by its last name, so a path to one of them is one of them.
func Escalates(name string) bool {
	return slices.Contains(escalating, path.Base(name))
}

// value: macOS's own sandbox, at the path macOS ships it, never one found on a path.
const sandbox = "/usr/bin/sandbox-exec"

// value: the programs that hand work to one started outside the sandbox, by launchd or by Launch Services, which a
// confined script never starts.
var handing = []string{"launchctl", "open"}

// value: the profile a script runs under on a Mac. Everything is allowed but the ways to root or to a password dialog:
// starting a program that reaches root by itself, by any path whose last name is one of them; asking the authorization
// daemon of macOS for a right, which is what draws its dialog, from any program; and handing work to a program outside
// the sandbox, by starting launchctl or open, by an Apple event or through Launch Services.
var profile = `(version 1)
(allow default)
(deny process-exec* (regex #"/(` + strings.Join(slices.Concat(escalating, handing), "|") + `)$"))
(deny mach-lookup (global-name "com.apple.authd"))
(deny appleevent-send)
(deny lsopen)`

// invariant: a command confined runs its own words under the sandbox of macOS with that profile, and every program it
// starts inherits it: a script that calls osascript or sudo by itself, at any depth, is refused by the kernel, which
// no reading of its words can be.
func Confined(argv []string) []string {
	return slices.Concat([]string{sandbox, "-p", profile}, argv)
}

// invariant: the program an admin step runs is a name by ADR-003's one rule: never empty, never opening with `-`,
// never holding a NUL; and the words of sudo end their options with `--` before it, so whatever it says is read as
// the program and its words, never as an option of sudo.
func argv(command contract.Command, options ...string) ([]string, error) {
	if command.Program == "" || strings.HasPrefix(command.Program, "-") || strings.ContainsRune(command.Program, 0) {
		return nil, contract.RootRefused.Of(command.Program)
	}
	return slices.Concat(options, []string{"--", command.Program}, command.Args), nil
}

// invariant: every admin step of a plan is a sound name before any is asked for: one that is not refuses the plan.
func sound(steps []contract.Admin) error {
	for _, step := range steps {
		if _, err := argv(step.Command); err != nil {
			return err
		}
	}
	return nil
}

// invariant: a command is one of the plan's admin steps when its program and its words are those of one, word for
// word.
func authorized(steps []contract.Admin, command contract.Command) bool {
	return slices.ContainsFunc(steps, func(step contract.Admin) bool {
		return step.Command.Program == command.Program && slices.Equal(step.Command.Args, command.Args)
	})
}

// value: a word as the owner reads it in a command: as it is when it is plain, quoted when it holds anything else.
var plain = regexp.MustCompile(`^[A-Za-z0-9_./=:@+,-]+$`)

// value: the exact command of an admin step, word by word, as the question shows it.
func shown(command contract.Command) string {
	words := slices.Concat([]string{command.Program}, command.Args)
	for i, word := range words {
		if !plain.MatchString(word) {
			words[i] = strconv.Quote(word)
		}
	}
	return strings.Join(words, " ")
}

// value: the question the owner answers: every admin step of the plan, its words and its exact command, with
// sudo's own escapes taken as words.
func question(steps []contract.Admin) string {
	said := make([]string, len(steps))
	for i, step := range steps {
		said[i] = step.Does + " (" + shown(step.Command) + ")"
	}
	return strings.ReplaceAll("Spwn asks the rights of an administrator for this plan alone, to run "+strings.Join(said, "; ")+". Password: ", "%", "%%")
}
