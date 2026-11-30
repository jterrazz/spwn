package domain

import (
	"path/filepath"
	"regexp"
	"strings"

	"spwn.sh/core/machine/hypervisor/contract"
)

// value: an image of a registry named by its content: a repository, then `@sha256:` and the sixty-four small hex
// digits of its digest, and nothing a tag could move.
var pinned = regexp.MustCompile(`^[a-z0-9]+([._-][a-z0-9]+)*(\.[a-z0-9-]+)*(:[0-9]+)?(/[a-z0-9]+([._-][a-z0-9]+)*)+@sha256:[0-9a-f]{64}$`)

// value: whether a source names its image by its digest alone.
func Pinned(source string) bool {
	return pinned.MatchString(source)
}

// value: a tag a guest mounts a share by: small letters, digits and dashes.
var tagged = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,62}$`)

// invariant: a share is handed to the hypervisor only when its folder is an absolute clean path other than the root,
// with no colon and no comma, the words `tart` splits a share by, and its tag is a plain word; anything else is
// `contract.Unshared`.
func Shared(name string, shares []contract.Share) error {
	for _, share := range shares {
		folder := share.Folder
		if !filepath.IsAbs(folder) || filepath.Clean(folder) != folder || folder == "/" || strings.ContainsAny(folder, ":,\n") || !tagged.MatchString(share.Tag) {
			return contract.Unshared.Of(name + ": " + folder)
		}
	}
	return nil
}
