package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

type PostInput struct {
	Channel string `json:"channel" call:"argument" help:"the channel, in lowercase letters, digits and dashes"`
	Text    string `json:"text" call:"argument" help:"the message"`
	Project string `json:"project" call:"flag" help:"the project folder; the current folder when absent"`
}

type Posted struct {
	Channel string `json:"channel"`
	Text    string `json:"text"`
}

var Post = call.Declaration[PostInput, Posted]{
	Name:    "board.post",
	Summary: "Post a message to a channel of a project's board.",
	Example: `board post general "the build is green"`,
	Errors:  []failure.Mode{BadChannel, EmptyText, NoProject, StoreFailed},
	Far:     true,
	Here:    func(in PostInput) bool { return in.Project != "" },
}
