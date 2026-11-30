package engine

import (
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"io/fs"
	"strings"

	"spwn.sh/core"
)

// value: the guest's own programs `make guests` built for this build, each `<os>-<arch>` beside the sum it recorded,
// `<os>-<arch>.sha256`; a build of the sources holds the placeholder alone.
//
//go:embed all:guests
var built embed.FS

const summed = ".sha256"

// value: the guest's own programs this build ships, read from the folder it embeds.
func Shipped() []core.GuestProgram {
	folder, err := fs.Sub(built, "guests")
	if err != nil {
		return nil
	}
	return Guests(folder)
}

// invariant: a guest's program is shipped only beside the sum the build recorded for it, and only when its bytes
// hold to that sum: a program with no sum, one whose sum differs, and a name that is not `<os>-<arch>` are left out,
// so a half-built or swapped program is never written into a machine. A build of the sources ships none.
func Guests(folder fs.FS) []core.GuestProgram {
	entries, err := fs.ReadDir(folder, ".")
	if err != nil {
		return nil
	}
	var shipped []core.GuestProgram
	for _, entry := range entries {
		name := entry.Name()
		system, arch, named := strings.Cut(name, "-")
		if !named || system == "" || arch == "" || strings.Contains(arch, "-") || entry.IsDir() || strings.HasSuffix(name, summed) {
			continue
		}
		bytes, err := fs.ReadFile(folder, name)
		if err != nil {
			continue
		}
		recorded, err := fs.ReadFile(folder, name+summed)
		if err != nil {
			continue
		}
		sum, fields := sha256.Sum256(bytes), strings.Fields(string(recorded))
		if len(fields) == 0 || fields[0] != hex.EncodeToString(sum[:]) {
			continue
		}
		shipped = append(shipped, core.GuestProgram{OS: system, Arch: arch, Bytes: bytes})
	}
	return shipped
}
