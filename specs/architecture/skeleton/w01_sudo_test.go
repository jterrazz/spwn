package skeleton_test

var fixturesW01 = []fixture{
	{"the program never runs sudo", "a command that runs as root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/root.go"] = "package files\n\nimport \"os/exec\"\n\nvar root = exec.Command(\"sudo\", \"reboot\")\n"
	}, ""},
	{"the program never runs sudo", "a script line that asks for root", func(f map[string]string) {
		f["primitives/board/internal/infrastructure/files/script.go"] = "package files\n\nconst script = \"sudo apt-get install git\"\n"
	}, ""},
}
