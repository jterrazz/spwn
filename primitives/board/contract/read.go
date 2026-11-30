package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type ReadInput struct {
	Channel string `json:"channel" call:"argument" help:"the channel to read"`
	Project string `json:"project" call:"flag" help:"the project folder; the current folder when absent"`
}

type Message struct {
	Number int    `json:"number"`
	Text   string `json:"text"`
}

type Thread struct {
	Channel  string    `json:"channel"`
	Messages []Message `json:"messages"`
}

var Read = call.Declaration[ReadInput, Thread]{
	Name:    "board.read",
	Summary: "Read the messages of a channel, oldest first.",
	Example: "board read general",
	Errors:  []failure.Mode{BadChannel, NoChannel, NoProject, StoreFailed},
	Far:     true,
}
