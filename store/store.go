package store

import (
	"spwn.sh/core/plugin"
	gitsigning "spwn.sh/store/plugins/git-signing"
)

// invariant: this file is the only place that names a plugin of the store in code. A plugin is its manifest; a
// setting of one that needs more than a manifest has an effect in the folder of the plugin, and its line here. The
// effect is gone when its folder and its line are, and nothing else of the repository changes.
var Effects = []plugin.Effect{
	gitsigning.Effect(),
}
