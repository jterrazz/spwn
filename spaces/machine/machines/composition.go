package machines

import (
	"spwn.sh/core/call"
	"spwn.sh/spaces/machine/machines/contract"
	"spwn.sh/spaces/machine/machines/internal/application"
	"spwn.sh/spaces/machine/machines/internal/application/ports"
	"spwn.sh/spaces/machine/machines/internal/infrastructure/tart"
)

func Compose() []call.Handler {
	return Over(tart.Host{})
}

func Over(host ports.Host) []call.Handler {
	machines := application.Machines{Host: host}
	return []call.Handler{
		call.Bind(contract.List, machines.List),
		call.Bind(contract.Start, machines.Start),
		call.Bind(contract.Delete, machines.Delete),
		call.BindWatch(contract.Watch, machines.Watch),
	}
}
