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

## Your code

Sign in to GitHub with `gh auth login`, set your Git name and address, then
clone a repository into `~/work`. Read each change before you push it.
