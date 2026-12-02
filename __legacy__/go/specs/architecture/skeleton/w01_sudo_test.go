package skeleton_test

var fixturesW01 = []fixture{
	{"root is reached through one port", "a command that runs as root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/root.go"] = "package files\n\nimport \"os/exec\"\n\nvar root = exec.Command(\"sudo\", \"reboot\")\n"
	}, ""},
	{"root is reached through one port", "a script line that asks for root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/script.go"] = "package files\n\nconst script = \"sudo apt-get install git\"\n"
	}, ""},
	{"root is reached through one port", "a run as root beside the port, in the door of this computer", func(f map[string]string) {
		f["core/engine/system/internal/infrastructure/local/root.go"] = "package local\n\nvar asRoot = []string{\"sudo\", \"-n\"}\n"
	}, ""},
	{"root is reached through one port", "a folder below the port's, which is not the port", func(f map[string]string) {
		f["core/engine/system/internal/infrastructure/root/more/more.go"] = "package more\n\nconst program = \"/usr/bin/sudo\"\n"
	}, ""},
	{"root is reached through one port", "root asked of osascript", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/ask.go"] = "package files\n\nconst ask = \"do shell script \\\"reboot\\\" with administrator privileges\"\n"
	}, ""},
}
