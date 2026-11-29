package app

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts"
	"spwn.sh/extensions/activity"
	"spwn.sh/extensions/automations"
	"spwn.sh/extensions/awake"
	"spwn.sh/extensions/bridge"
	"spwn.sh/extensions/ports"
	"spwn.sh/extensions/storage"
)

// invariant: this file is the only place of the repository that names an extension. An extension is in the program
// when its line is here, and gone when its folder and its line are; one that is an outline is listed like the others,
// and holds nothing that runs.
var Extensions = []extension.Extension{
	accounts.Extension(),
	activity.Extension(),
	awake.Extension(),
	automations.Extension(),
	bridge.Extension(),
	ports.Extension(),
	storage.Extension(),
}
