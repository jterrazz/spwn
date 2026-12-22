# Start here

Your own work waits for one thing: Claude signed in to your account.

```sh
export PATH="$HOME/.local/bin:$PATH"
claude auth login
```

Until then a sample shows this computer working. Its data is made up,
it needs no account and it takes a few seconds.

```sh
job-sample
```

The results land in `~/work/sample`. Run it again to make them again.
Delete that folder when you like. Nothing puts it back but `job-sample`,
and the checks of this computer never look at it.

Once Claude is signed in, open a terminal in the folder of your work and run
`claude`. Read the skills in `~/.claude/skills` before using them on private
files. Keep credentials out of `~/work`.

## Your tickets

**What works today: a file.** Export the tickets from your help desk as CSV
or JSON and put the file in `~/work/tickets`. Ask Claude to sort them by
urgency and draft the replies into a file. Read each draft, then send it
yourself from your help desk. Nothing here sends a reply.

**Your help desk is not connected.** No connector comes with this computer
and Spwn has tried none. To connect one you need:

- A help desk that offers a connector (an MCP server) or an API.
- An account or key from its administrator that can read tickets and cannot
  send, close or delete them.
- The agreement of whoever answers for your customers' data. Claude reads
  what the tickets say.

Add the connector to Claude with `claude mcp add`, as your help desk explains.
Try it on one ticket before a whole queue.
