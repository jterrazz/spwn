package fake_test

import (
	"testing"

	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/specs/fake"
	"spwn.sh/primitives/board/specs/gatewaytest"
)

func TestTheFakePassesThePortSuite(t *testing.T) {
	gatewaytest.Messages(t, func(*testing.T) (gateway.Messages, string) {
		return fake.NewMessages("project"), "project"
	})
}
