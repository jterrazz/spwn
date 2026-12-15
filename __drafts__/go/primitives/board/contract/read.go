package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type ReadInput struct {
	Channel string `json:"channel" call:"argument" help:"the channel to read"`
	Project string `json:"project" call:"flag" help:"the project folder; the current folder when absent"`
	Lines   string `json:"lines" call:"flag" short:"n" help:"how many messages from the end, 50 when not given; 0 is every message"`
	Follow  string `json:"follow" call:"switch" short:"f" help:"keep printing new messages until Ctrl-C"`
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
	Summary: "Read the last messages of a channel, oldest first, and the messages posted next while it follows.",
	Example: "board read general --lines 20 --follow",
	Errors:  []failure.Mode{BadChannel, BadLines, NoChannel, NoProject, StoreFailed},
	Far:     true,
	Here:    func(in ReadInput) bool { return in.Project != "" },
}
