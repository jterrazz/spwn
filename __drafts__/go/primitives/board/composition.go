package board

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/application"
	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/infrastructure/files"
)

// invariant: the one place the board's adapters meet its contracts; a program
// lists the brick by calling Compose with how the folder of a project is opened,
// through its one door to the files of the computer, and knows nothing else of it.
func Compose(opens contract.Opens) []call.Handler {
	return Over(files.Messages{Opens: opens})
}

func Over(messages gateway.Messages) []call.Handler {
	board := application.Board{Messages: messages}
	return []call.Handler{
		call.Bind(contract.Post, board.Post),
		call.BindFollow(contract.Read, board.Read),
	}
}
