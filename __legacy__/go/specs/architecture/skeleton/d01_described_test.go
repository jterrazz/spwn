package skeleton_test

import (
	"strings"
)

var fixturesD01 = []fixture{
	{described, "a purpose of two sentences", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = strings.Replace(f["primitives/flow/brick.yaml"], "It is flow.", "It is flow. It grows.", 1)
		f["primitives/flow/README.md"] = readme("flow", "It is flow. It grows.")
	}, ""},
	{described, "a README that says something else than the declaration", func(f map[string]string) {
		f["primitives/flow/README.md"] = readme("flow", "It is something else.")
	}, ""},
	{described, "an outline that does not say its contract", func(f map[string]string) {
		f["core/machine/image/README.md"] = readme("image", "It is image.") + "\nAnd a plan.\n"
	}, "An outline says no contract"},
	{described, "a face with no declaration", func(f map[string]string) {
		delete(f, "app/desktop/face.yaml")
	}, ""},
	{described, "a home decided by no one the rule knows", func(f map[string]string) {
		f["core/machine/image/brick.yaml"] += "decided-by: someone\n"
	}, ""},
	{described, "a kind of the source with no README", func(f map[string]string) {
		delete(f, "store/plugins/README.md")
	}, ""},
	{described, "a unit beside the zones whose README says something else", func(f map[string]string) {
		f["docs/guides/README.md"] = readme("guides", "It is something else.")
	}, ""},
	{described, "a live brick that does not say what it never does", func(f map[string]string) {
		f["primitives/board/README.md"] = readme("board", "It is board.") + "\n## Owns\n\n- Channels.\n"
	}, ""},
	{described, "an extension that does not say what it never does", func(f map[string]string) {
		f["extensions/storage/README.md"] = readme("storage", "It is storage.")
	}, ""},
	{described, "an extension with no manifest", func(f map[string]string) {
		delete(f, "extensions/storage/extension.yaml")
	}, ""},
	{described, "a zone with no README", func(f map[string]string) {
		delete(f, "core/kernel/README.md")
	}, ""},
	{described, "a folder of zones with no README", func(f map[string]string) {
		delete(f, "core/README.md")
	}, ""},
	{described, "a state outside the closed list", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "soon")
	}, ""},
	{described, "a brick of the kernel with no ring", func(f map[string]string) {
		f["core/kernel/call/brick.yaml"] = brick("call", "living")
	}, ""},
	{described, "a part that lives nowhere", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "home: [core/machine]", "home: [core/moon]", 1)
	}, ""},
}
