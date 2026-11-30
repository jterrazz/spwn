package tart

import (
	"bytes"
	"context"
	"path/filepath"
	"runtime"
	"slices"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
)

// value: the places Homebrew installs `tart` at, on Apple silicon then on an Intel Mac, said as one list a build for
// a proof replaces whole with `-X`; never a folder searched by name, as a PATH is.
var installed = "/opt/homebrew/bin/tart:/usr/local/bin/tart"

// value: the first bytes of a program of each system: Mach-O, thin in either order or universal, on a Mac, and ELF on
// Linux.
var native = map[string][][]byte{
	"darwin": {{0xcf, 0xfa, 0xed, 0xfe}, {0xce, 0xfa, 0xed, 0xfe}, {0xfe, 0xed, 0xfa, 0xcf}, {0xfe, 0xed, 0xfa, 0xce}, {0xca, 0xfe, 0xba, 0xbe}},
	"linux":  {{0x7f, 'E', 'L', 'F'}},
}

// value: the `tart` the engine runs, read once at the places Homebrew installs it, on this system.
func Installed(ctx context.Context, installs system.Installs) (string, error) {
	return Find(ctx, installs, runtime.GOOS, filepath.SplitList(installed))
}

// invariant: `tart` is never looked for by its name on a PATH, so a script the released Spwn puts first on it is never
// run. Each place is read in its order, its links followed, and the first that holds a file is the one: its file is
// the `tart` run, by its absolute path, only when it is a program of the system it runs on and never a script, owned by
// root or by the account the engine runs as, and writable by no one else. Nothing at any place is TartMissing;
// anything else at the first place that holds a file is TartUntrusted, and no place after it is read.
func Find(ctx context.Context, installs system.Installs, on string, places []string) (string, error) {
	for _, place := range places {
		found, there, err := installs.Installed(ctx, place)
		if err != nil {
			return "", contract.TartUntrusted.Because(place, err)
		}
		if !there {
			continue
		}
		if why := untrusted(found, on); why != "" {
			return "", contract.TartUntrusted.Of(place + ": " + why)
		}
		return found.Path, nil
	}
	return "", contract.TartMissing.Of(strings.Join(places, ", "))
}

func untrusted(found system.Installed, on string) string {
	switch {
	case bytes.HasPrefix(found.Head, []byte("#!")):
		return found.Path + " is a script"
	case !slices.ContainsFunc(native[on], func(magic []byte) bool { return bytes.Equal(found.Head, magic) }):
		return found.Path + " is no program of " + on
	case found.Owner != system.Root && found.Owner != system.Self:
		return found.Path + " is owned by another account"
	case found.Permissions&0o022 != 0:
		return found.Path + " can be changed by others than its owner"
	case found.Permissions&0o111 == 0:
		return found.Path + " cannot be run"
	}
	return ""
}
