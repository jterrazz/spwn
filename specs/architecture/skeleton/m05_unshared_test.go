package skeleton_test

var fixturesM05 = []fixture{
	{unshared, "an engine that binds the released engine's socket", func(f map[string]string) {
		f["app/engine/place.go"] = "package engine\n\nconst socket = \"station/engine.sock\"\n"
	}, "The new engine takes the released engine's socket"},
	{unshared, "an engine that opens the released engine's folder of state", func(f map[string]string) {
		f["app/engine/place.go"] = "package engine\n\nimport (\n\t\"os\"\n\t\"path/filepath\"\n)\n\nvar state = filepath.Join(os.Getenv(\"HOME\"), \".local\", \"state\", \"station\")\n"
	}, ""},
	{unshared, "a page that writes the released engine's folder of state as a path", func(f map[string]string) {
		f["core/agent/README.md"] += "\nIts socket is `~/.local/state/station/engine.sock`.\n"
	}, ""},
	{unshared, "a variable of the released engine", func(f map[string]string) {
		f["app/engine/place.go"] = "package engine\n\nconst override = \"STATION_ENGINE_SOCKET\"\n"
	}, ""},
	{unshared, "the released engine's bundle", func(f map[string]string) {
		f["app/desktop/native/tauri.conf.json"] = "{\"identifier\": \"com.jterrazz.station.menubar\"}\n"
	}, ""},
	{unshared, "a launch label under the released Spwn's bundle, beside this tree's own id", func(f map[string]string) {
		f["app/desktop/native/tauri.conf.json"] = "{\"identifier\": \"com.jterrazz.spwn.next\", \"label\": \"com.jterrazz.spwn.engine\"}\n"
	}, ""},
	{unshared, "the hypervisor's home of the released engine", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/tart/home.go"] = "package tart\n\nconst home = \"TART_HOME\"\n"
	}, ""},
	{unshared, "the hypervisor's adapter that reads the home the process holds", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/tart/home.go"] = "package tart\n\nimport \"os\"\n\nvar home = os.Getenv(\"TART_HOME\")\n"
	}, ""},
	{unshared, "an engine that sets the hypervisor's home outside its adapter", func(f map[string]string) {
		f["app/engine/hypervisor.go"] = "package engine\n\nconst home = \"TART_HOME=\"\n"
	}, ""},
	{unshared, "the hypervisor's folder in a home", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/tart/home.go"] = "package tart\n\nconst home = \"~/.tart\"\n"
	}, ""},
	{unshared, "the hypervisor's home named by a second file of its adapter", func(f map[string]string) {
		f["core/machine/hypervisor/internal/infrastructure/tart/run.go"] = "package tart\n\nconst inherited = \"TART_HOME\"\n"
	}, ""},
	{unshared, "the one file that sets the hypervisor's home, pointing it at the folder in a home", func(f map[string]string) {
		f["core/machine/hypervisor/internal/infrastructure/tart/home.go"] += "\nconst released = \"TART_HOME=~/.tart\"\n"
	}, ""},
}
