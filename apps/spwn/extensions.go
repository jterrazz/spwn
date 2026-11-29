package spwn

import (
	"spwn.sh/core/extension"
	"spwn.sh/extensions/accounts"
	"spwn.sh/extensions/git"
	"spwn.sh/extensions/storage"
)

// invariant: this file is the only place of the repository that names an extension. An extension is in the program
// when its line is here, and gone when its folder and its line are.
var Extensions = []extension.Extension{
	accounts.Extension(),
	git.Extension(),
	storage.Extension(),
}
