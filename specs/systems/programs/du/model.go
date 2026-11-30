package du

import (
	"fmt"
	"maps"
	"path"
	"slices"
	"strings"

	"spwn.sh/specs/systems/program"
)

// value: `du -skPx <path>`, the kibibytes a file or a folder takes on its disk, said before the path as it was given,
// a relative one from the folder the run starts in. A file takes its bytes in whole blocks of 4 KiB; on Linux a
// folder takes one block of its own, on a Mac none. A path that is not there says so and exits 1; a folder under it
// the user cannot read is said by its path, its files are not counted, and the run exits 1 after the total. A
// state whose kernel is neither is unproven. It reads nothing of a machine it writes.
func Model() program.Model {
	return program.Model{
		Program: "du",
		Claims:  []program.Claim{{Shape: "-skPx <path>", Answer: size}},
	}
}

const block = 4096

func size(state program.State, words map[string]string, _ string) (program.Answer, program.State) {
	given := words["path"]
	at := given
	if !path.IsAbs(at) {
		at = path.Join(state.Workdir, at)
	}
	at = path.Clean(at)
	linux := state.Hardware.Kernel == "Linux"
	if !linux && state.Hardware.Kernel != "Darwin" {
		return program.Answer{Unproven: true}, state
	}
	if !state.Exists(at) {
		if linux {
			return program.Answer{Stderr: fmt.Sprintf("du: cannot access '%s': No such file or directory\n", given), Exit: 1}, state
		}
		return program.Answer{Stderr: fmt.Sprintf("du: %s: No such file or directory\n", given), Exit: 1}, state
	}
	if content, file := state.Files[at]; file {
		return program.Answer{Stdout: fmt.Sprintf("%d\t%s\n", blocks(content), given)}, state
	}
	kibibytes, refused := 0, []string{}
	for _, folder := range folders(state, at) {
		if linux {
			kibibytes += block / 1024
		}
		if !readable(state, folder) {
			refused = append(refused, folder)
		}
	}
	for name, content := range state.Files {
		if strings.HasPrefix(name, at+"/") && !slices.ContainsFunc(refused, func(folder string) bool { return strings.HasPrefix(name, folder+"/") }) {
			kibibytes += blocks(content)
		}
	}
	answer := program.Answer{Stdout: fmt.Sprintf("%d\t%s\n", kibibytes, given)}
	for _, folder := range refused {
		named := given + strings.TrimPrefix(folder, at)
		if linux {
			answer.Stderr += fmt.Sprintf("du: cannot read directory '%s': Permission denied\n", named)
		} else {
			answer.Stderr += fmt.Sprintf("du: %s: Permission denied\n", named)
		}
		answer.Exit = 1
	}
	return answer, state
}

func blocks(content string) int {
	return (len(content) + block - 1) / block * (block / 1024)
}

// value: the folder and every folder under it the state holds, made, owned, given a mode, or holding a file, in order.
func folders(state program.State, at string) []string {
	found := map[string]bool{at: true}
	named := slices.Concat(slices.Collect(maps.Keys(state.Folders)), slices.Collect(maps.Keys(state.Owners)), slices.Collect(maps.Keys(state.Modes)))
	for _, name := range named {
		if _, file := state.Files[name]; !file && strings.HasPrefix(name, at+"/") {
			found[path.Clean(name)] = true
		}
	}
	for name := range state.Files {
		for folder := path.Dir(name); strings.HasPrefix(folder, at+"/"); folder = path.Dir(folder) {
			found[folder] = true
		}
	}
	return slices.Sorted(maps.Keys(found))
}

// invariant: a folder is read by the machine's user when its mode lets its owner read it and that owner is the user,
// or lets everyone read it.
func readable(state program.State, folder string) bool {
	mode := state.Mode(folder)
	if _, other := state.Owner(folder).Account(); other {
		return mode&0o004 != 0
	}
	return mode&0o400 != 0
}
