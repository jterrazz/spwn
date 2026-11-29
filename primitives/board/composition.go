package board

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/application"
	needs "spwn.sh/primitives/board/internal/application/contract"
	"spwn.sh/primitives/board/internal/infrastructure/files"
)

// invariant: the one place the board's adapters meet its contracts; a program
// lists the brick by calling Compose and knows nothing else of it.
func Compose() []call.Handler {
	return Over(files.Messages{})
}

func Over(messages needs.Messages) []call.Handler {
	board := application.Board{Messages: messages}
	return []call.Handler{
		call.Bind(contract.Post, board.Post),
		call.Bind(contract.Read, board.Read),
	}
}
