package authorizedkey

import (
	"encoding/base64"
	"errors"
	"slices"
	"strings"

	"spwn.sh/core/plugin"
)

// value: the kinds of public key the sign-in server reads, as the first word of a line of `authorized_keys`.
var kinds = []string{
	"ssh-ed25519",
	"ssh-rsa",
	"ecdsa-sha2-nistp256",
	"ecdsa-sha2-nistp384",
	"ecdsa-sha2-nistp521",
	"sk-ssh-ed25519@openssh.com",
	"sk-ecdsa-sha2-nistp256@openssh.com",
}

// invariant: the value is one public key and only it: its kind, its body, and a comment of one word or none. Options
// in front of a key, a second key, a private key and anything not one line are refused, so the block holds the key it
// was given and nothing that widens what it may do. The block lands in `.ssh/authorized_keys` of the home, a file the
// core makes closed to every other user.
func Effect() plugin.Effect {
	return plugin.Effect{
		Name:    "authorized-key",
		Summary: "The one public key that may sign in to the machine over ssh.",
		Blocks: func(value string) ([]plugin.Block, error) {
			key, err := public(value)
			if err != nil {
				return nil, err
			}
			return []plugin.Block{{File: ".ssh/authorized_keys", Mode: 0o600, Comment: "#", Lines: []string{key}}}, nil
		},
	}
}

func public(value string) (string, error) {
	if strings.Contains(value, "PRIVATE KEY") {
		return "", errors.New("it is a private key, and only a public key is ever written")
	}
	if strings.ContainsAny(value, "\n\r") {
		return "", errors.New("it is more than one line: one public key, as `ssh-keygen` writes it")
	}
	words := strings.Fields(value)
	switch {
	case len(words) < 2 || len(words) > 3:
		return "", errors.New("it is no public key: a kind, a body and at most a comment")
	case !slices.Contains(kinds, words[0]):
		return "", errors.New("its first word is no kind of key the sign-in server reads: options in front of a key are never written")
	}
	body, err := base64.StdEncoding.DecodeString(words[1])
	if err != nil || len(body) < 4+len(words[0]) || string(body[4:4+len(words[0])]) != words[0] {
		return "", errors.New("its body is not a key of the kind it names")
	}
	return strings.Join(words, " "), nil
}
