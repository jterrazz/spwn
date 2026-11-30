package skeleton_test

import (
	"strings"
)

var fixturesD01 = []fixture{
	{described, "a purpose of two sentences", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = strings.Replace(f["primitives/flow/brick.yaml"], "It is flow.", "It is flow. It grows.", 1)
		f["primitives/flow/README.md"] = readme("flow", "It is flow. It grows.")
	}, "primitives/flow: its purpose is not one sentence", ""},
	{described, "a README that says something else than the declaration", func(f map[string]string) {
		f["primitives/flow/README.md"] = readme("flow", "It is something else.")
	}, "primitives/flow/README.md: does not open with its title and its purpose, word for word", ""},
	{described, "an outline that does not say its contract", func(f map[string]string) {
		f["core/machine/image/README.md"] = readme("image", "It is image.") + "\nAnd a plan.\n"
	}, "core/machine/image/README.md: an outline says its contract in three lines", "An outline says no contract"},
	{described, "a face with no declaration", func(f map[string]string) {
		delete(f, "app/desktop/face.yaml")
	}, `app/desktop/face.yaml: declares the face ""`, ""},
	{described, "a home decided by no one the rule knows", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] += "decided-by: someone\n"
	}, `core/machine/image/brick.yaml: decided-by "someone"`, ""},
	{described, "a kind of the source with no README", func(f map[string]string) {
		delete(f, "store/plugins/README.md")
	}, "store/plugins/README.md: does not open with its title and its purpose", ""},
	{described, "a unit beside the zones whose README says something else", func(f map[string]string) {
		f["docs/guides/README.md"] = readme("guides", "It is something else.")
	}, "docs/guides/README.md: does not open with its title and its purpose", ""},
	{described, "a live brick that does not say what it never does", func(f map[string]string) {
		f["primitives/board/README.md"] = readme("board", "It is board.") + "\n## Owns\n\n- Channels.\n"
	}, "primitives/board/README.md: does not say what it owns and what it never does", ""},
	{described, "an extension that does not say what it never does", func(f map[string]string) {
		f["extensions/storage/README.md"] = readme("storage", "It is storage.")
	}, "extensions/storage/README.md: does not say what it owns and what it never does", ""},
	{described, "an extension with no manifest", func(f map[string]string) {
		delete(f, "extensions/storage/extension.yaml")
	}, `extensions/storage/extension.yaml: declares the extension ""`, ""},
	{described, "a zone with no README", func(f map[string]string) {
		delete(f, "core/kernel/README.md")
	}, "core/kernel/README.md: does not open with its title and its purpose", ""},
	{described, "a folder of zones with no README", func(f map[string]string) {
		delete(f, "core/README.md")
	}, "core/README.md: a folder of zones opens with its title", ""},
	{described, "a state outside the closed list", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "soon")
	}, `primitives/flow/brick.yaml: status "soon"`, ""},
	{described, "a brick of the kernel with no ring", func(f map[string]string) {
		f["core/kernel/call/brick.yaml"] = brick("call", "living")
	}, "core/kernel/call/brick.yaml: a brick of the kernel, and only one, declares its ring", ""},
	{described, "a part that lives nowhere", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "home: [core/machine]", "home: [core/moon]", 1)
	}, "product.yaml: the part Machines lives in core/moon, which is no zone and no brick", ""},
}
