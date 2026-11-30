package skeleton_test

import (
	"strings"
)

var fixturesK05 = []fixture{
	{beside, "a brick that asks the system where the home is", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar home, _ = os.UserHomeDir()\n"
	}, "A brick finds its own folder"},
	{beside, "a brick that names a folder of the library of a Mac", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst logs = \"Library/Logs/spwn\"\n"
	}, ""},
	{beside, "a brick that joins a root by hand", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nvar state = filepath.Join(home, \".local\", \"state\")\n"
	}, ""},
	{beside, "a product that names no leaf", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "leaf: spwn-next\n", "", 1)
	}, ""},
	{beside, "a leaf that is the name of the program", func(f map[string]string) {
		f["product.yaml"] = strings.Replace(f["product.yaml"], "leaf: spwn-next\n", "leaf: spwn\n", 1)
	}, "The program shares its folder with the release it replaces"},
	{beside, "a brick that names another folder of the roots", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst socket = \"~/.local/state/spwn/engine.sock\"\n"
	}, "A brick writes outside the leaf"},
	{beside, "a second place that writes the leaf", func(f map[string]string) {
		f["core/machine/machine/composition.go"] += "\nconst leaf = \"spwn-next\"\n"
	}, ""},
}
