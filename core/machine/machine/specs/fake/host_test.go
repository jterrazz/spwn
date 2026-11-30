package fake_test

import (
	"testing"

	"spwn.sh/core/machine/machine/internal/application/gateway"
	"spwn.sh/core/machine/machine/internal/domain"
	"spwn.sh/core/machine/machine/specs/fake"
	"spwn.sh/core/machine/machine/specs/gatewaytest"
)

func TestTheFakeIsAHost(t *testing.T) {
	gatewaytest.Host(t, func(_ *testing.T, fleet ...domain.Machine) gateway.Host {
		host := fake.New(fleet...).Says("up\n", 3, "sh", "-c", "echo up; exit 3")
		host.Disk = gatewaytest.ImageDisk
		return host
	})
}
