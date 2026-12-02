package contract

import "spwn.sh/core/kernel/failure"

var (
	BadChannel = failure.Mode{
		Code:   "board.bad-channel",
		Type:   failure.Refused,
		When:   "the channel's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first",
		Repair: "name it like `general` or `release-notes`",
	}
	BadLines = failure.Mode{
		Code:   "board.bad-lines",
		Type:   failure.Refused,
		When:   "the number of messages is not a whole number from 0",
		Repair: "give --lines a whole number, 0 for every message",
	}
	EmptyText = failure.Mode{
		Code:   "board.empty-text",
		Type:   failure.Refused,
		When:   "the message holds no visible character",
		Repair: "give the message as one quoted word after the channel",
	}
	NoChannel = failure.Mode{
		Code:   "board.no-channel",
		Type:   failure.NotFound,
		When:   "nothing was ever posted to this channel of the project",
		Repair: "post to it first, or check the name and the --project folder",
	}
	NoProject = failure.Mode{
		Code:   "board.no-project",
		Type:   failure.NotFound,
		When:   "the project folder does not exist",
		Repair: "give an existing folder with --project, or run from inside the project",
	}
	StoreFailed = failure.Mode{
		Code:   "board.store-failed",
		Type:   failure.Failed,
		When:   "the board's files could not be read or written",
		Repair: "check the rights of the project's `board/` folder, then run it again",
	}
)
