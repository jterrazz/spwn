package store

import (
	"embed"

	"spwn.sh/core/plugin"
	authorizedkey "spwn.sh/store/plugins/authorized-key"
	gitidentity "spwn.sh/store/plugins/git-identity"
	gitsigning "spwn.sh/store/plugins/git-signing"
)

// invariant: this file is the only place that names a plugin of the store in code. A plugin is its manifest; a
// setting of one that needs more than a manifest has an effect in the folder of the plugin, and its line here. The
// effect is gone when its folder and its line are, and nothing else of the repository changes.
var Effects = []plugin.Effect{
	authorizedkey.Effect(),
	gitidentity.Effect(),
	gitsigning.Effect(),
}

// value: the store as the program carries it, the source `@spwn` of the Library: every folder of a kind, as it is
// written here, byte for byte.
//
//go:embed agents images packs plugins teams templates
var Files embed.FS
