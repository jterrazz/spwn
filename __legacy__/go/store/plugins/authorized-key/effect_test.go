package authorizedkey_test

import (
	"encoding/base64"
	"encoding/binary"
	"slices"
	"testing"

	"spwn.sh/core/plugin"
	authorizedkey "spwn.sh/store/plugins/authorized-key"
)

func public(kind string) string {
	body := binary.BigEndian.AppendUint32(nil, uint32(len(kind)))
	body = append(body, kind...)
	body = binary.BigEndian.AppendUint32(body, 32)
	body = append(body, slices.Repeat([]byte{7}, 32)...)
	return kind + " " + base64.StdEncoding.EncodeToString(body)
}

// invariant: the block holds the one public key given, its words as `ssh-keygen` writes them, in the user's
// `authorized_keys`, a file closed to others.
func TestTheBlockHoldsTheKeyItWasGiven(t *testing.T) {
	key := public("ssh-ed25519") + " owner@mac"
	blocks, err := authorizedkey.Effect().Blocks("  " + key + " ")
	want := []plugin.Block{{File: ".ssh/authorized_keys", Mode: 0o600, Comment: "#", Lines: []string{key}}}
	if err != nil || len(blocks) != 1 || blocks[0].File != want[0].File || blocks[0].Mode != want[0].Mode || !slices.Equal(blocks[0].Lines, want[0].Lines) {
		t.Errorf("got %v, %v", blocks, err)
	}
	if err := blocks[0].Sound(); err != nil {
		t.Error(err)
	}
}

// invariant: anything but one public key is refused, in a sentence that never repeats what it was given.
func TestAnythingButOnePublicKeyIsRefused(t *testing.T) {
	for value, want := range map[string]string{
		"-----BEGIN OPENSSH " + "PRIVATE KEY-----\nb3Blbn\n-----END OPENSSH " + "PRIVATE KEY-----": "it is a private key, and only a public key is ever written",
		public("ssh-ed25519") + "\n" + public("ssh-rsa"):                                           "it is more than one line: one public key, as `ssh-keygen` writes it",
		`command="/bin/sh" ` + public("ssh-ed25519"):                                               "its first word is no kind of key the sign-in server reads: options in front of a key are never written",
		"ssh-ed25519":                  "it is no public key: a kind, a body and at most a comment",
		public("ssh-ed25519") + " a b": "it is no public key: a kind, a body and at most a comment",
		"ssh-ed25519 " + public("ssh-rsa")[len("ssh-rsa "):]: "its body is not a key of the kind it names",
		"ssh-ed25519 not*base64":                             "its body is not a key of the kind it names",
	} {
		if _, err := authorizedkey.Effect().Blocks(value); err == nil || err.Error() != want {
			t.Errorf("%q: got %v, want %s", value, err, want)
		}
	}
}
