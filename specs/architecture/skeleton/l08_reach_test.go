package skeleton_test

import (
	"strings"
)

var fixturesL08 = []fixture{
	{reach, "a call marked far that the brick does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    far: [machine.stop]\n"
	}, ""},
	{reach, "a call of the vault reached from a paired Mac", func(f map[string]string) {
		f["core/engine/vault/README.md"] = outlined("vault", "It is vault.")
		f["core/engine/vault/brick.yaml"] = brick("vault", "outline", "publishes:\n    calls: [vault.list]\n    far: [vault.list]\n")
	}, "A paired Mac reaches the vault"},
	{reach, "a device that clears what is said of itself", func(f map[string]string) {
		f["core/engine/findings/README.md"] = outlined("findings", "It is findings.")
		f["core/engine/findings/brick.yaml"] = brick("findings", "outline", "publishes:\n    calls: [needs.list, needs.clear]\n    far: [needs.list, needs.clear]\n")
	}, "A device clears what is said of itself"},
	{reach, "a plan of a call the brick does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    plans: [machine.delete]\n"
	}, ""},
	{reach, "an extension whose call for a device is reached from a paired Mac", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] = strings.Replace(f["extensions/accounts/extension.yaml"], "on: machine", "on: device, far: true", 1)
	}, ""},
}
