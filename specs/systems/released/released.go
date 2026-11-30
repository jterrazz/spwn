package released

// value: the name the released Spwn keeps its files under in each root the system gives it.
const Leaf = "station"

// value: the name of the released Spwn's command line on the PATH, which lists the machines it runs.
const Program = "station"

// value: the released Spwn's tree in a home whose roots are the system's defaults, rows 1 to 10 of ENGINE-BESIDE's
// table: its state, its stores, its keys, its logs, its machines, its settings, the owner's files it writes, its
// binary, and the shim of `tart` it lays beside it.
var Tree = map[string]string{
	".local/state/station/agent.sock":                    "",
	".local/state/station/device-key.pub":                "ssh-ed25519 AAAA released\n",
	".local/state/station/device-key.enclave":            "enclave\n",
	".local/state/station/device-key-unattended.enclave": "enclave\n",
	".local/state/station/vault.json":                    "{}\n",
	".local/state/station/leases.json":                   "{}\n",
	".local/state/station/ledger.json":                   "{}\n",
	".local/state/station/journal.jsonl":                 "{}\n",
	".local/state/station/devices.json":                  "{}\n",
	".local/state/station/engine.json":                   "{}\n",
	".local/state/station/engine.lock":                   "41\n",
	".local/state/station/runs.lock":                     "",
	".local/state/station/runs/dev.pid":                  "42\n",
	".local/state/station/known_hosts/dev":               "dev ssh-ed25519 AAAA\n",
	".local/state/station/logs/engine.log":               "started\n",
	".local/share/station/vms/dev/config.json":           "{}\n",
	".config/station/preferences.json":                   "{}\n",
	".config/station/services.env":                       "",
	".cache/station/release.json":                        "{}\n",
	".ssh/config":                                        "Host dev\n    IdentityAgent ~/.local/state/station/agent.sock\n",
	".zshrc":                                             "# >>> spwn >>>\n# <<< spwn <<<\n",
	".agents/skills/spwn/SKILL.md":                       "# spwn\n",
	".claude/skills/spwn/SKILL.md":                       "# spwn\n",
	".local/bin/station":                                 "#!/bin/sh\n",
	".local/bin/tart":                                    "#!/bin/sh\nexec /opt/homebrew/bin/tart \"$@\"\n",
	".tart/vms/dev/config.json":                          "{}\n",
}
