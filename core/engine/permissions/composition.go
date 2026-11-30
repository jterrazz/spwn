package permissions

import (
	"spwn.sh/core/engine/permissions/contract"
	"spwn.sh/core/engine/permissions/internal/application"
	"spwn.sh/core/engine/permissions/internal/application/gateway"
	"spwn.sh/core/engine/permissions/internal/infrastructure/macos"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
)

// invariant: the brick answers for the Mac the engine runs on, never for a machine: its two calls take no machine,
// and the one command it runs goes through the door it is handed.
func Compose(mac system.Runner) []call.Handler {
	return Over(mac, macos.Untold{})
}

// value: the same calls, with what the window told read from where a proof says.
func Over(mac system.Runner, told gateway.Told) []call.Handler {
	permissions := application.Permissions{Told: told, Settings: macos.Settings{Runner: mac}}
	return []call.Handler{
		call.Bind(contract.List, permissions.List),
		call.Bind(contract.Ask, permissions.Ask),
	}
}
