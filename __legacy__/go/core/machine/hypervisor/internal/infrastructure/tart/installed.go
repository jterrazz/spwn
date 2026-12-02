package tart

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"path/filepath"
	"runtime"
	"slices"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/machine/hypervisor/contract"
)

// value: the first bytes of a program of each system: Mach-O, thin in either order or universal, on a Mac, and ELF on
// Linux.
var native = map[string][][]byte{
	"darwin": {{0xcf, 0xfa, 0xed, 0xfe}, {0xce, 0xfa, 0xed, 0xfe}, {0xfe, 0xed, 0xfa, 0xcf}, {0xfe, 0xed, 0xfa, 0xce}, {0xca, 0xfe, 0xba, 0xbe}},
	"linux":  {{0x7f, 'E', 'L', 'F'}},
}

// value: the engine's own `tart`, inside its own folder of data, as the released Spwn keeps its own inside its own:
// the program of the app bundle `tart.app` in the folder `tart`.
func Place(data string) string {
	return filepath.Join(data, "tart", "tart.app", "Contents", "MacOS", "tart")
}

// invariant: `tart` is never looked for by its name on a PATH, nor where Homebrew installs it, so a script the
// released Spwn puts first on the PATH, or a program the admin group can change, is never run. The engine runs
// its own copy alone, at Place, by its absolute path, and only when that path is the file itself, no link, and the file
// is a program of the system it runs on, never a script, owned by the account the engine runs as and writable by no
// one else, in a folder that is the account's too and that no one else can write. Nothing there is TartMissing; anything else there is TartUntrusted. What is answered is the file as it was
// read, with the device and inode of the file and of its folder, which every run is held to.
func Find(ctx context.Context, installs system.Installs, on, place string) (system.Installed, error) {
	found, there, err := installs.Installed(ctx, place)
	if err != nil {
		return system.Installed{}, contract.TartUntrusted.Because(place, err)
	}
	if !there {
		return system.Installed{}, contract.TartMissing.Of(place)
	}
	if why := untrusted(found, on, place); why != "" {
		return system.Installed{}, contract.TartUntrusted.Of(place + ": " + why)
	}
	return found, nil
}

// invariant: before each run the file at place is read again, and it is run only when it is still the one Find
// answered: the same file in the same folder, by device and inode, and still a program only its owner can change.
func held(ctx context.Context, installs system.Installs, place string, was system.Installed) error {
	now, err := Find(ctx, installs, runtime.GOOS, place)
	if err != nil {
		return err
	}
	if now.File != was.File || now.Folder != was.Folder {
		return contract.TartUntrusted.Of(place + ": " + place + " is not the file it was when the engine read it")
	}
	return nil
}

func untrusted(found system.Installed, on, place string) string {
	switch {
	case found.Path != place:
		return place + " is a link"
	case bytes.HasPrefix(found.Head, []byte("#!")):
		return found.Path + " is a script"
	case !slices.ContainsFunc(native[on], func(magic []byte) bool { return bytes.Equal(found.Head, magic) }):
		return found.Path + " is no program of " + on
	case found.Owner != system.Self:
		return found.Path + " is not owned by the engine's account"
	case found.Permissions&0o022 != 0:
		return found.Path + " can be changed by others than its owner"
	case found.Permissions&0o111 == 0:
		return found.Path + " cannot be run"
	case found.FolderOwner != system.Self:
		return filepath.Dir(found.Path) + " is not owned by the engine's account"
	case found.FolderPermissions&0o022 != 0:
		return filepath.Dir(found.Path) + " can be changed by others than its owner"
	}
	return ""
}

// value: where the program and the sum recorded for it at install are, below the engine's folder of data, the root of
// the door of files.
const (
	programName = "tart/tart.app/Contents/MacOS/tart"
	sumName     = "tart/tart.sum"
)

// value: the most bytes of the program that are read to be summed, and of the sum recorded for it.
const (
	programBound = 256 << 20
	sumBound     = 128
)

// invariant: the program is run only when the sum of its bytes, read through the door of files, is the one recorded
// when it was placed: a sum never recorded, one that is not a sum, or another sum, is TartUntrusted, so a program put
// there by anything but the install is never run.
func Sealed(ctx context.Context, files system.Files) error {
	recorded, err := files.Read(ctx, sumName, sumBound)
	if err != nil {
		return contract.TartUntrusted.Because(sumName+": no sum was recorded at install", err)
	}
	program, err := files.Read(ctx, programName, programBound)
	if err != nil {
		return contract.TartUntrusted.Because(programName, err)
	}
	summed := sha256.Sum256(program.Bytes)
	if strings.TrimSpace(string(recorded.Bytes)) != hex.EncodeToString(summed[:]) {
		return contract.TartUntrusted.Of(programName + ": its bytes are not the ones summed at install")
	}
	return nil
}
