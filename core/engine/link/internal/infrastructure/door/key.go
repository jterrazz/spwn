package door

import (
	"context"
	"encoding/asn1"
	"errors"
	"fmt"
	"io"
	"math/big"
	"strings"

	"golang.org/x/crypto/ssh"
)

// value: this Mac's device key as the door holds it: its public line, and its signature of a message, in ASN.1, of
// the SHA-256 of that message, as an enclave signs.
type Key struct {
	Own  func(ctx context.Context) (string, error)
	Sign func(ctx context.Context, message []byte) (string, []byte, error)
}

// value: the one key type a Mac's device key is, and the one the door and its dialer sign with.
func signing() []string { return []string{ssh.KeyAlgoECDSA256} }

// invariant: the door and its dialer speak only these key exchanges, ciphers and MACs: a library default never widens
// the link, since every list is set here and none is left empty for the library to fill.
func algorithms() ssh.Config {
	return ssh.Config{
		KeyExchanges: []string{ssh.KeyExchangeMLKEM768X25519, ssh.KeyExchangeCurve25519},
		Ciphers:      []string{ssh.CipherChaCha20Poly1305, ssh.CipherAES256GCM, ssh.CipherAES128GCM},
		MACs:         []string{ssh.HMACSHA256ETM, ssh.HMACSHA512ETM},
	}
}

// value: a public key as the book reads one: its type and its base64, nothing after.
func lineOf(key ssh.PublicKey) string {
	return strings.TrimSpace(string(ssh.MarshalAuthorizedKey(key)))
}

// value: the device key as ssh signs with it.
func (k Key) signer(ctx context.Context) (ssh.Signer, error) {
	if k.Own == nil || k.Sign == nil {
		return nil, errors.New("this Mac holds no device key")
	}
	line, err := k.Own(ctx)
	if err != nil {
		return nil, err
	}
	public, _, _, _, err := ssh.ParseAuthorizedKey([]byte(line))
	if err != nil {
		return nil, err
	}
	if public.Type() != ssh.KeyAlgoECDSA256 {
		return nil, fmt.Errorf("the device key is %s, not a P-256 key", public.Type())
	}
	return signer{ctx: ctx, key: k, public: public}, nil
}

type signer struct {
	ctx    context.Context
	key    Key
	public ssh.PublicKey
}

func (s signer) PublicKey() ssh.PublicKey { return s.public }

// invariant: the device key signs the message itself, since an enclave hashes what it signs, and only with the key
// the signer stands for; the signature is then worded as ssh's `ecdsa-sha2-nistp256`.
func (s signer) Sign(_ io.Reader, message []byte) (*ssh.Signature, error) {
	line, der, err := s.key.Sign(s.ctx, message)
	if err != nil {
		return nil, err
	}
	if fields := strings.Fields(line); len(fields) < 2 || fields[0]+" "+fields[1] != lineOf(s.public) {
		return nil, errors.New("the device key changed while it signed")
	}
	var rs struct{ R, S *big.Int }
	if rest, err := asn1.Unmarshal(der, &rs); err != nil || len(rest) > 0 {
		return nil, errors.New("the device key's signature is not ASN.1 ECDSA")
	}
	return &ssh.Signature{Format: s.public.Type(), Blob: ssh.Marshal(rs)}, nil
}
