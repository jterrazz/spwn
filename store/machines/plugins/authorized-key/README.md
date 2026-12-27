# authorized-key

The one public key that may sign in to the machine over ssh, kept as a marked block of `~/.ssh/authorized_keys`.

- Writes only the key it was given: one line, a kind the sign-in server reads, its body, and at most a comment. Options in front of a key, a second key and a private key are refused.
- Is written and taken back by the core, through the door of the files: a file it makes is the user's alone (`0600`), a file or folder that is not the user's is refused, and the owner's own lines around the block stay byte for byte.
- A block the owner edited since is his: it is left, and the taking back says the key it holds may still sign in.
