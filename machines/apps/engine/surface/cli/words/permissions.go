package words

import (
	"github.com/jterrazz/studio-station/apps/engine/core/fail"
	"github.com/jterrazz/studio-station/apps/engine/permissions"
)

const permissionsRead = "station permissions"

func permissionsWords() map[fail.Code]Wording {
	return map[fail.Code]Wording{
		permissions.CannotAsk: func(e *fail.Error) (string, string) {
			return "the engine cannot ask macOS for " + permissions.ID(e.Subject).Word() + ": " + e.Detail["why"], permissionsRead
		},
		permissions.NotReported: func(e *fail.Error) (string, string) {
			return "the engine takes no report of " + permissions.ID(e.Subject).Word() + ": " + e.Detail["why"], permissionsRead
		},
	}
}
