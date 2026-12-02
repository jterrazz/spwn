---
name: board
description: Channels of messages kept in a project folder, posted and read by people and agents alike.
---

# board

Channels of messages kept in a project folder, posted and read by people and agents alike.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## board post

Post a message to a channel of a project's board.

```sh
spwn-next board post general "the build is green"
```

Usage: `spwn-next board post <channel> <text> [--project <project>] [--json]`

- `<channel>`: the channel, in lowercase letters, digits and dashes
- `<text>`: the message
- `--project`: the project folder; the current folder when absent

When it fails:

- `board.bad-channel` (refused, exit 2): the channel's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `general` or `release-notes`.
- `board.empty-text` (refused, exit 2): the message holds no visible character. Repair: give the message as one quoted word after the channel.
- `board.no-project` (not-found, exit 2): the project folder does not exist. Repair: give an existing folder with --project, or run from inside the project.
- `board.store-failed` (failed, exit 1): the board's files could not be read or written. Repair: check the rights of the project's `board/` folder, then run it again.

## board read

Read the last messages of a channel, oldest first, and the messages posted next while it follows.

```sh
spwn-next board read general --lines 20 --follow
```

Usage: `spwn-next board read <channel> [--project <project>] [--lines|-n <lines>] [--follow|-f] [--json]`

- `<channel>`: the channel to read
- `--project`: the project folder; the current folder when absent
- `--lines`, `-n`: how many messages from the end, 50 when not given; 0 is every message
- `--follow`, `-f`: keep printing new messages until Ctrl-C

When it follows, it keeps answering, each new part as it comes, until it is interrupted.

When it fails:

- `board.bad-channel` (refused, exit 2): the channel's name is not 1 to 63 lowercase letters, digits and dashes, a dash never first. Repair: name it like `general` or `release-notes`.
- `board.bad-lines` (refused, exit 2): the number of messages is not a whole number from 0. Repair: give --lines a whole number, 0 for every message.
- `board.no-channel` (not-found, exit 2): nothing was ever posted to this channel of the project. Repair: post to it first, or check the name and the --project folder.
- `board.no-project` (not-found, exit 2): the project folder does not exist. Repair: give an existing folder with --project, or run from inside the project.
- `board.store-failed` (failed, exit 1): the board's files could not be read or written. Repair: check the rights of the project's `board/` folder, then run it again.
