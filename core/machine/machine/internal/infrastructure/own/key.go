package own

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/binary"
	"encoding/pem"
	"errors"
	"path"
	"sync"

	systemcontract "spwn.sh/core/engine/system/contract"
)

// value: where this Mac's key for its guests lies in the engine's folder of data, and the most bytes it is read to.
const (
	keyFolder = "machines"
	keyMost   = 4096
)

var keyFile = path.Join(keyFolder, "guest-key.pem")

// value: this Mac's key for the guests its engine made: a P-256 key made once, in a file of the engine's folder of
// data closed to everyone but the owner, signing as a device key does; each guest's user `admin` trusts its public
// line alone. Open is the door of that folder.
type Key struct {
	Open func(ctx context.Context) (systemcontract.Files, error)
	mu   sync.Mutex
	held *ecdsa.PrivateKey
}

// invariant: the key is read from its file, or made there when no file is, once: the folder is made closed to
// everyone but the owner, and the file written mode 0600 over nothing, so a key another process wrote first is kept
// and read again. A file that holds no P-256 key is refused, and nothing is written over it.
func (k *Key) private(ctx context.Context) (*ecdsa.PrivateKey, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.held != nil {
		return k.held, nil
	}
	if k.Open == nil {
		return nil, errors.New("this engine has no folder of data to keep a key for its machines in")
	}
	files, err := k.Open(ctx)
	if err != nil {
		return nil, err
	}
	if err := files.Private(ctx, keyFolder); err != nil {
		return nil, err
	}
	read, err := files.Read(ctx, keyFile, keyMost)
	if err != nil && !is(err, systemcontract.NoFile) {
		return nil, err
	}
	if err != nil || !read.Seen.There {
		made, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			return nil, err
		}
		der, err := x509.MarshalECPrivateKey(made)
		if err != nil {
			return nil, err
		}
		if err := files.Write(ctx, keyFile, pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: der}), 0o600, systemcontract.Seen{}); err != nil {
			return nil, err
		}
		if read, err = files.Read(ctx, keyFile, keyMost); err != nil {
			return nil, err
		}
	}
	block, _ := pem.Decode(read.Bytes)
	if block == nil || block.Type != "EC PRIVATE KEY" {
		return nil, errors.New(keyFile + " holds no key of this Mac for its machines")
	}
	parsed, err := x509.ParseECPrivateKey(block.Bytes)
	if err != nil || parsed.Curve != elliptic.P256() {
		return nil, errors.New(keyFile + " holds no P-256 key of this Mac for its machines")
	}
	k.held = parsed
	return parsed, nil
}

// value: the public line of the key, as a line of `authorized_keys` writes it, with no comment.
func (k *Key) Own(ctx context.Context) (string, error) {
	private, err := k.private(ctx)
	if err != nil {
		return "", err
	}
	return line(&private.PublicKey)
}

// value: the line of the key and its signature of the SHA-256 of message, in ASN.1, as a device key signs.
func (k *Key) Sign(ctx context.Context, message []byte) (string, []byte, error) {
	private, err := k.private(ctx)
	if err != nil {
		return "", nil, err
	}
	public, err := line(&private.PublicKey)
	if err != nil {
		return "", nil, err
	}
	sum := sha256.Sum256(message)
	signature, err := ecdsa.SignASN1(rand.Reader, private, sum[:])
	return public, signature, err
}

func line(public *ecdsa.PublicKey) (string, error) {
	point, err := public.Bytes()
	if err != nil {
		return "", err
	}
	var blob []byte
	for _, field := range [][]byte{[]byte("ecdsa-sha2-nistp256"), []byte("nistp256"), point} {
		blob = binary.BigEndian.AppendUint32(blob, uint32(len(field)))
		blob = append(blob, field...)
	}
	return "ecdsa-sha2-nistp256 " + base64.StdEncoding.EncodeToString(blob), nil
}
