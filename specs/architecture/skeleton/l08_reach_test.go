package skeleton_test

import (
	"strings"
)

var fixturesL08 = []fixture{
	{reach, "a call marked far that the brick does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    far: [machine.stop]\n"
	}, "core/machine/machine/brick.yaml: marks machine.stop as reached from a paired Mac, and does not declare it", ""},
	{reach, "a call of the vault reached from a paired Mac", func(f map[string]string) {
		f["core/engine/vault/README.md"] = outlined("vault", "It is vault.")
		f["core/engine/vault/brick.yaml"] = brick("vault", "outline", "publishes:\n    calls: [vault.list]\n    far: [vault.list]\n")
	}, "core/engine/vault/brick.yaml: marks vault.list as reached from a paired Mac: a call of `vault` is answered to this Mac alone", "A paired Mac reaches the vault"},
	{reach, "a device that clears what is said of itself", func(f map[string]string) {
		f["core/engine/findings/README.md"] = outlined("findings", "It is findings.")
		f["core/engine/findings/brick.yaml"] = brick("findings", "outline", "publishes:\n    calls: [needs.list, needs.clear]\n    far: [needs.list, needs.clear]\n")
	}, "core/engine/findings/brick.yaml: marks needs.clear as reached from a paired Mac: a device never clears what is said of itself", "A device clears what is said of itself"},
	{reach, "a plan of a call the brick does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    plans: [machine.delete]\n"
	}, "core/machine/machine/brick.yaml: says machine.delete can be planned, and does not declare it", ""},
	{reach, "an extension whose call for a device is reached from a paired Mac", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "on: machine", "on: device, far: true", 1)
	}, "extensions/accounts/extension.yaml: marks accounts.list as reached from a paired Mac, and it acts on a device: what acts on this Mac is answered to this Mac alone", ""},
}
