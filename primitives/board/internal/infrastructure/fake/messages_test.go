package fake_test

import (
	"testing"

	"spwn.sh/primitives/board/internal/application/contract"
	"spwn.sh/primitives/board/internal/application/contract/contracttest"
	"spwn.sh/primitives/board/internal/infrastructure/fake"
)

func TestTheFakePassesThePortSuite(t *testing.T) {
	contracttest.Messages(t, func(*testing.T) (contract.Messages, string) {
		return fake.NewMessages("project"), "project"
	})
}
