package skeleton_test

var fixturesW04 = []fixture{
	{"an ssh agent is spoken to by the link alone", "the engine face that imports the code of an ssh agent", func(f map[string]string) {
		f["app/engine/relay.go"] = "package engine\n\nimport \"golang.org/x/crypto/ssh/agent\"\n\nvar _ = agent.NewKeyring\n"
	}, "The agent the engine serves relays the owner's own"},
	{"an ssh agent is spoken to by the link alone", "a brick that reads the owner's agent by its variable", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/own/agent.go"] = "package own\n\nconst owners = \"SSH_AUTH_SOCK\"\n"
	}, ""},
	{"an ssh agent is spoken to by the link alone", "the link's own agent that finds the owner's by its variable", func(f map[string]string) {
		f["core/engine/link/internal/infrastructure/door/relay.go"] = "package door\n\nimport \"os\"\n\nvar his = os.Getenv(\"SSH_AUTH_SOCK\")\n"
	}, ""},
	{"an ssh agent is spoken to by the link alone", "the released fleet's adapter that imports an agent", func(f map[string]string) {
		f["core/machine/machine/internal/infrastructure/replaced/agent.go"] = "package replaced\n\nimport _ \"golang.org/x/crypto/ssh/agent\"\n"
	}, ""},
}
