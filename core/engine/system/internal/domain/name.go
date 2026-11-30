package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"spwn.sh/core/engine/system/contract"
)

// invariant: a name is read by its words alone, before anything is opened: it is one or more names joined by
// slashes, none empty, `.` or `..`, and none holding a NUL; so no name reaches outside its folder by its letters.
func Clean(name string) ([]string, error) {
	if name == "" || strings.HasPrefix(name, "/") || strings.ContainsRune(name, 0) {
		return nil, contract.Outside.Of(name)
	}
	parts := strings.Split(name, "/")
	for _, part := range parts {
		if part == "" || part == "." || part == ".." {
			return nil, contract.Outside.Of(name)
		}
	}
	return parts, nil
}

// value: what is seen of the bytes of a file there.
func Saw(data []byte) contract.Seen {
	sum := sha256.Sum256(data)
	return contract.Seen{There: true, Sum: hex.EncodeToString(sum[:])}
}

// invariant: what is there is what was seen: both absent, or both there with the same bytes.
func Same(seen contract.Seen, there bool, data []byte) bool {
	if !there || !seen.There {
		return there == seen.There
	}
	return Saw(data) == seen
}

// value: the mode a write leaves: the one the file had, or the one asked for a new file; the bits of permission
// alone, so a write never makes a file that runs as its owner or a group.
func Kept(had contract.Permissions, there bool, asked contract.Permissions) contract.Permissions {
	if there {
		return had & 0o777
	}
	return asked & 0o777
}
