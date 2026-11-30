package domain

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/binary"
	"regexp"
	"slices"
	"strings"

	"spwn.sh/core/engine/device/contract"
)

const (
	// value: the two kinds of public key a device is paired by: the one a Secure Enclave holds, and the one an ssh
	// key of a phone or a terminal holds.
	enclaveKind = "ecdsa-sha2-nistp256"
	sshKind     = "ssh-ed25519"
	curve       = "nistp256"
)

// value: a public key as the book knows it: its fingerprint alone. The key itself is never kept, so nothing the
// program prints or remembers can hand it back.
type Fingerprint string

// invariant: a public key line is `<type> <base64> [comment]`, read whole, as RFC 4253 section 6.6 and RFC 5656
// section 3.1 lay its blob out: its type, then its point, and not one byte more. Only a public key is read: a
// private key, or anything else, is refused without a word of it repeated.
func Read(line, name string) (Fingerprint, error) {
	fields := strings.Fields(line)
	if len(fields) < 2 || (fields[0] != enclaveKind && fields[0] != sshKind) {
		return "", contract.BadKey.Of(name)
	}
	blob, err := base64.StdEncoding.DecodeString(fields[1])
	if err != nil || !whole(fields[0], blob) {
		return "", contract.BadKey.Of(name)
	}
	return Of(blob), nil
}

// value: OpenSSH's fingerprint of a key blob: `SHA256:` and the unpadded base64 of its digest.
func Of(blob []byte) Fingerprint {
	sum := sha256.Sum256(blob)
	return Fingerprint("SHA256:" + base64.RawStdEncoding.EncodeToString(sum[:]))
}

// invariant: two fingerprints are compared in a time that does not depend on where they first differ, so a far
// peer that presents keys learns nothing of the book from how long its refusal took.
func Same(a, b Fingerprint) bool {
	return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

func whole(kind string, blob []byte) bool {
	got, body, ok := field(blob)
	if !ok || string(got) != kind {
		return false
	}
	switch kind {
	case sshKind:
		point, rest, ok := field(body)
		return ok && len(point) == 32 && len(rest) == 0
	default:
		named, after, ok := field(body)
		if !ok || string(named) != curve {
			return false
		}
		point, rest, ok := field(after)
		if !ok || len(rest) != 0 {
			return false
		}
		_, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), point)
		return err == nil
	}
}

func field(blob []byte) (value, rest []byte, ok bool) {
	if len(blob) < 4 {
		return nil, nil, false
	}
	n := uint64(binary.BigEndian.Uint32(blob))
	if n > uint64(len(blob)-4) {
		return nil, nil, false
	}
	return blob[4 : 4+n], blob[4+n:], true
}

// value: the public half of this Mac's device key, as the line its enclave answers, read for its point.
func Public(line string) (*ecdsa.PublicKey, Fingerprint, bool) {
	fields := strings.Fields(line)
	if len(fields) < 2 || fields[0] != enclaveKind {
		return nil, "", false
	}
	blob, err := base64.StdEncoding.DecodeString(fields[1])
	if err != nil || !whole(enclaveKind, blob) {
		return nil, "", false
	}
	_, body, _ := field(blob)
	_, after, _ := field(body)
	point, _, _ := field(after)
	key, err := ecdsa.ParseUncompressedPublicKey(elliptic.P256(), point)
	if err != nil {
		return nil, "", false
	}
	return key, Of(blob), true
}

// invariant: a key proves a message only as an enclave signs one: the line is an `ecdsa-sha2-nistp256` key read
// whole, and its signature, in ASN.1, is of the SHA-256 of the message. Any other key, or a signature of anything
// else, proves nothing.
func Proves(line string, message, signature []byte) bool {
	public, _, ok := Public(line)
	if !ok {
		return false
	}
	sum := sha256.Sum256(message)
	return ecdsa.VerifyASN1(public, sum[:], signature)
}

var named = regexp.MustCompile(`^[a-z][a-z0-9-]{0,62}$`)

// invariant: a device is named as a machine is: a small letter, then small letters, digits and dashes, 63 at most,
// so its name can never reach a path, a flag or another device's prefix.
func Named(name string) error {
	if !named.MatchString(name) {
		return contract.BadName.Of(name)
	}
	return nil
}

// invariant: a device may use the channels it was paired for, each a family of the program's calls, each named
// once and kept sorted; none named is every channel the program has.
func Channels(written string, families []string) ([]string, error) {
	if strings.TrimSpace(written) == "" {
		return slices.Sorted(slices.Values(families)), nil
	}
	var chosen []string
	for _, word := range strings.Split(written, ",") {
		word = strings.TrimSpace(word)
		if !slices.Contains(families, word) || slices.Contains(chosen, word) {
			return nil, contract.BadChannels.Of(written)
		}
		chosen = append(chosen, word)
	}
	slices.Sort(chosen)
	return chosen, nil
}
