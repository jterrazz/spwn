package domain

import (
	"crypto/ecdsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/core/engine/device/contract"
)

// value: the highest generation the book is written at, past any count of pairings and forgettings, so the next
// one never overflows and a head above it is one Spwn never wrote. It is the last integer a reader in JavaScript
// holds exactly.
const MaxGeneration uint64 = 1 << 53

// value: what this Mac last wrote of its book, as the keychain keeps it: the generation, raised by every pairing
// and forgetting, and the SHA-256 of the book as written. The zero head is a Mac that never wrote one.
type Head struct {
	Generation uint64
	Digest     string
}

// value: the book as a change reads it: its generation and its devices, each with its seal.
type Book struct {
	Generation uint64
	Devices    []contract.Entry
}

// invariant: a book is read from its document whole; a generation that is no number Spwn writes reads as one past
// the last, which no head anchors.
func FromDocument(document contract.BookDocument) Book {
	generation, err := strconv.ParseUint(document.Generation, 10, 64)
	if err != nil || generation > MaxGeneration {
		generation = MaxGeneration + 1
	}
	return Book{Generation: generation, Devices: slices.Clone(document.Devices)}
}

func (b Book) Document() contract.BookDocument {
	devices := b.Devices
	if devices == nil {
		devices = []contract.Entry{}
	}
	return contract.BookDocument{Generation: strconv.FormatUint(b.Generation, 10), Devices: devices}
}

// invariant: the digest covers the generation and every byte of every entry, its seal included, in the order the
// entries were paired.
func (b Book) Digest() string {
	data, err := json.Marshal(b.Document())
	if err != nil {
		return ""
	}
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// invariant: a book is the one this Mac last wrote when the head the keychain holds is its generation and its
// digest; with no head kept, only the book never written is, the empty one. A head past the last generation is
// one Spwn never wrote, so it anchors nothing.
func (b Book) Anchored(head Head, kept bool) bool {
	if !kept {
		return b.Generation == 0 && len(b.Devices) == 0
	}
	return head.Generation >= 1 && head.Generation <= MaxGeneration && b.Generation == head.Generation && b.Digest() == head.Digest
}

// invariant: a change writes one generation past the one the keychain anchors, and never past the last: at the
// last, the generation stays and the digest alone tells two books apart.
func Next(anchored uint64) uint64 {
	return min(anchored, MaxGeneration-1) + 1
}

func (b Book) Head() Head {
	return Head{Generation: b.Generation, Digest: b.Digest()}
}

// value: the words this Mac's device key signs for one entry, so an entry written by anything but this Mac's
// engine is never trusted.
func Message(entry contract.Entry) []byte {
	return []byte("spwn device seal\n" + entry.Name + "\n" + entry.Fingerprint + "\n" + strings.Join(entry.Channels, ",") + "\n" + entry.Added)
}

// invariant: an entry is trusted only when its seal is this Mac's signature of its words.
func Sealed(entry contract.Entry, own *ecdsa.PublicKey) bool {
	if own == nil {
		return false
	}
	signature, err := base64.StdEncoding.DecodeString(entry.Seal)
	if err != nil {
		return false
	}
	sum := sha256.Sum256(Message(entry))
	return ecdsa.VerifyASN1(own, sum[:], signature)
}

// invariant: a book holds each name once and each key once, and never this Mac's own key; an entry whose seal
// failed gives way to the device paired again under its name or by its key.
func (b Book) Admit(entry contract.Entry, own Fingerprint, key *ecdsa.PublicKey) (Book, error) {
	if Same(Fingerprint(entry.Fingerprint), own) {
		return b, contract.OwnKey.Of(entry.Name)
	}
	kept := make([]contract.Entry, 0, len(b.Devices)+1)
	for _, held := range b.Devices {
		same := held.Name == entry.Name || Same(Fingerprint(held.Fingerprint), Fingerprint(entry.Fingerprint))
		switch {
		case same && Sealed(held, key):
			return b, contract.Duplicate.Of(entry.Name + ": " + held.Name)
		case same:
			continue
		}
		kept = append(kept, held)
	}
	return Book{Generation: b.Generation, Devices: append(kept, entry)}, nil
}

func (b Book) Forget(name string) (Book, bool) {
	kept := slices.DeleteFunc(slices.Clone(b.Devices), func(held contract.Entry) bool { return held.Name == name })
	return Book{Generation: b.Generation, Devices: kept}, len(kept) != len(b.Devices)
}

// invariant: the holder of a key is the trusted entry of that key alone: every entry is compared, so the time a
// refusal takes says nothing of where in the book a key would have been.
func (b Book) Holder(presented Fingerprint, key *ecdsa.PublicKey) (contract.Entry, bool) {
	var found contract.Entry
	held := false
	for _, entry := range b.Devices {
		if Same(Fingerprint(entry.Fingerprint), presented) && Sealed(entry, key) && !held {
			found, held = entry, true
		}
	}
	return found, held
}
