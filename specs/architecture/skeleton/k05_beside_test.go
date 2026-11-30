package skeleton_test

import (
	"strings"
)

var fixturesK05 = []fixture{
	{beside, "a brick that asks the system where the home is", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar home, _ = os.UserHomeDir()\n"
	}, "core/machine/machine/composition.go: says os.UserHomeDir", "A brick finds its own folder"},
	{beside, "a brick that names a folder of the library of a Mac", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst logs = \"Library/Logs/spwn\"\n"
	}, "core/machine/machine/composition.go: names the folder Library/Logs/spwn", ""},
	{beside, "a brick that joins a root by hand", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar state = filepath.Join(home, \".local\", \"state\")\n"
	}, "core/machine/machine/composition.go: says Join(home, \".local\"", ""},
	{beside, "a product that names no leaf", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "leaf: spwn-next\n", "", 1)
	}, "product.yaml: names no leaf", ""},
	{beside, "a leaf that is the name of the program", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "leaf: spwn-next\n", "leaf: spwn\n", 1)
	}, "product.yaml: the leaf is `spwn`, the name of the program", "The program shares its folder with the release it replaces"},
	{beside, "a brick that names another folder of the roots", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst socket = \"~/.local/state/spwn/engine.sock\"\n"
	}, "core/machine/machine/composition.go: names the folder .local/state/spwn", "A brick writes outside the leaf"},
	{beside, "a second place that writes the leaf", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst leaf = \"spwn-next\"\n"
	}, "core/machine/machine/composition.go: writes the leaf `spwn-next`", ""},
}
