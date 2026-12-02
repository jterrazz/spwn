package plugin

import "spwn.sh/core/kernel/schema"

// value: the keys a manifest no longer has, said out of kindness to whoever still writes one: each is the words of
// a refusal, and nothing here is read, converted or kept alive.
// invariant: this file is the only place of the folder that names an old shape, and it holds this list alone.
var retired = []schema.Hint{
	schema.Retired("manifest", "a plugin says its kind and no number, so remove the line"),
	schema.Retired("name", "a plugin is named by its file, `<name>.yaml`, so remove the line"),
}
