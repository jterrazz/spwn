# Update Spwn

Put the latest Spwn in place of yours in about five minutes. Your machines, their disks and your
preferences stay where they are.

1. **Quit Spwn.** Your running machines keep running.

2. **Make room for the new one.** The installer never replaces an app or a command. So move the old app aside, and remove
   the old command, which is only a link:

    ```sh
    mv ~/Applications/Spwn.app ~/Spwn-old-$(date +%Y%m%d).app
    rm ~/.local/bin/spwn
    ```

3. **Install the latest release:**

    ```sh
    curl -fsSLO https://raw.githubusercontent.com/jterrazz/spwn/main/scripts/install/install.sh
    sh install.sh
    ```

    It ends with the place of the app and of the command.

4. **Open Spwn** from `~/Applications`, then check the version:

    ```sh
    spwn --version
    ```

Once your machines are as you left them, move the old app from your home folder to the Trash.

## Coming from 0.1.0

- **Stop each machine that is on, then start every machine once.** Spwn finishes protecting a machine when
  it starts. One that was already running, or that you leave off, is not protected yet. If a start says it could
  not finish, do what it says and start it again.
- **Copy your files again** if you used `spwn machines cp` on files that are not plain text, such as
  pictures or archives. 0.1.0 could alter them.
- **Your own tools stay.** If you changed a package, a tool or a skill yourself, Spwn leaves it and
  says why.

## Give an older machine its own ssh key

Each machine you create now makes its own ssh host key, the one that tells your Mac which machine answers.
A machine you already have keeps its key, and works as before. To give it its own, save your work, delete the
machine and create it again.

## Next

- [What Spwn cannot do yet](../concepts/limits.md) saves you a surprise.
- [The changelog](../../CHANGELOG.md) lists what each version changed.
