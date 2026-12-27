# harbour-fleet

An invented fleet: the machines of a small map printer that does not exist. The proofs of spwn read it as they would a
real one, so it holds every form a fleet writes and nothing of anyone's.

```text
machinefiles/   what a machine is, 14 files
    common-*        what machines share: all, a side (mac, guest), an image (ubuntu)
    berth-*         a machine that stays and follows its file
    visit-*         a machine made for one use and thrown away
packs/          one list two files share: crew-tools
plugins/        what owns files or scripts: 14 folders
    deck-*  crew-*  hold-*  guest-*  press-*
```

| Machine                  | Follows          | Said at its creation     |
| ------------------------ | ---------------- | ------------------------ |
| `domekitchen-desk`       | `berth-desk`     | nothing: it is this Mac  |
| `domekitchen-tower`      | `berth-tower`    | nothing: it is this Mac  |
| `domekitchen-linux`      | `berth-workshop` | nothing: the file's size |
| `domekitchen-linux-mini` | `berth-workshop` | `--memory 32G`           |
| `domekitchen-macos`      | `berth-foundry`  | nothing: the file's size |

Down a chain, lists unite and the nearest file wins a leaf of a map. Two files side by side may never give one leaf
differently. No secret lives here: an account is a sign-in or a `vault:` name.
