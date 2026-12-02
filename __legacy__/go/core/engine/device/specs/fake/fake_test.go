package fake_test

import (
	"testing"

	"spwn.sh/core/engine/device"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/engine/device/specs/gatewaytest"
)

func TestTheAnchorHeldInTheProcessPassesTheSuite(t *testing.T) {
	gatewaytest.Anchor(t, func(*testing.T) (device.Anchor, func()) {
		anchor := &fake.Anchor{}
		return anchor, func() { anchor.Locked = true }
	})
}
