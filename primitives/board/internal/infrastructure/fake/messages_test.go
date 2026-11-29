package fake_test

import (
	"testing"

	"spwn.sh/primitives/board/internal/application/ports"
	"spwn.sh/primitives/board/internal/application/ports/portstest"
	"spwn.sh/primitives/board/internal/infrastructure/fake"
)

func TestTheFakePassesThePortSuite(t *testing.T) {
	portstest.Messages(t, func(*testing.T) (ports.Messages, string) {
		return fake.NewMessages("project"), "project"
	})
}
