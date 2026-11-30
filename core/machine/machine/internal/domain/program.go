package domain

import (
	"strings"
)

// value: where the guest's own program lies in a machine, from the home of the user the engine logs in as, beside the
// copy written before it is checked and the copy it replaced.
const (
	ProgramPath = ".local/bin/spwn-next"
	Staged      = ProgramPath + ".new"
	Before      = ProgramPath + ".prev"
)

// value: the words that ask the program in its place the version it answers.
func Hello() []string { return []string{ProgramPath, "--version"} }

// value: the words that write what the command is handed on its input to the staged copy, its folder made first and
// the copy made runnable; the path is handed to the script as an argument, never written into it.
func Write() []string {
	return []string{"sh", "-c", `mkdir -p "$(dirname "$1")" && cat > "$1" && chmod 0755 "$1"`, "sh", Staged}
}

// value: the words that sum the staged copy in the machine, by the program its system has: `shasum` on macOS,
// `sha256sum` on Linux.
func Sum(system string) []string {
	if system == MacOS {
		return []string{"shasum", "-a", "256", Staged}
	}
	return []string{"sha256sum", Staged}
}

// value: the words that put the staged copy in the program's place in one rename, the program there before kept as
// the copy before by a second name of the same file, made first.
func Swap() []string {
	return []string{"sh", "-c", `{ [ ! -e "$1" ] || ln -f "$1" "$2"; } && mv -f "$3" "$1"`, "sh", ProgramPath, Before, Staged}
}

// value: the words that put the staged copy in the program's place in one rename, the copy before left as it is: for a
// program in place that answered no version, which never becomes the way back.
func Replace() []string {
	return []string{"mv", "-f", Staged, ProgramPath}
}

// value: the words that put the copy before back in the program's place in one rename, or take the program away when
// there was none before.
func Back() []string {
	return []string{"sh", "-c", `if [ -e "$2" ]; then mv -f "$2" "$1"; else rm -f "$1"; fi`, "sh", ProgramPath, Before}
}

// value: the words that take the staged copy away.
func Discard() []string { return []string{"rm", "-f", Staged} }

// value: the sum a summing program printed first on its line, in small letters; empty when it printed none.
func Summed(output string) string {
	fields := strings.Fields(output)
	if len(fields) == 0 || len(fields[0]) != 64 || strings.Trim(strings.ToLower(fields[0]), "0123456789abcdef") != "" {
		return ""
	}
	return strings.ToLower(fields[0])
}

// value: whether a hello answered the version, written with or without its `v`.
func Answers(output, version string) bool {
	return strings.TrimPrefix(strings.TrimSpace(output), "v") == strings.TrimPrefix(version, "v")
}
