package application

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/internal/application/gateway"
	"spwn.sh/core/engine/device/internal/domain"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/record"
)

// value: the store of the book, one document under one key, so a pairing and a forgetting each write it whole. Only
// the owner can pair a device again, so a reset never reaches it.
var Store = record.Declare("device.book", record.Kept, contract.BookOf)

const key = "book"

func OpenBook(shelf record.Shelf) record.Book[contract.BookDocument] {
	return record.Open(Store, contract.BookOf, shelf)
}

type Devices struct {
	Book     record.Book[contract.BookDocument]
	Key      gateway.Key
	Presence gateway.Presence
	Anchor   gateway.Anchor
	Clock    gateway.Clock
	// value: the families of the calls the program answers, each a channel a device may be paired for.
	Families func() []string
	// invariant: one change of the book at a time: a pairing and a forgetting read the head, write it, then write
	// the book, and none interleaves with another.
	changing *sync.Mutex
	// value: the highest generation of a book this engine found anchored or wrote whole, kept for the life of the
	// process: a head or a book below it was put back.
	seen *atomic.Uint64
}

func New(devices Devices) Devices {
	devices.changing = &sync.Mutex{}
	devices.seen = &atomic.Uint64{}
	return devices
}

func (d Devices) raise(generation uint64) {
	for {
		seen := d.seen.Load()
		if generation <= seen || d.seen.CompareAndSwap(seen, generation) {
			return
		}
	}
}

// value: the book as this Mac stands with it: the book read, the head it is anchored by, whether the keychain
// answered, and this Mac's key.
type standing struct {
	book      domain.Book
	head      domain.Head
	kept      bool
	unchecked bool
	changed   bool
}

func is(err error, mode failure.Mode) bool {
	var known *failure.Error
	return errors.As(err, &known) && known.Mode.Code == mode.Code
}

func (d Devices) own(ctx context.Context) (string, error) {
	line, err := d.Key.Public(ctx)
	if err != nil {
		if is(err, contract.NoKey) {
			return "", err
		}
		return "", contract.NoKey.Because("this Mac", err)
	}
	if _, _, ok := domain.Public(line); !ok {
		return "", contract.NoKey.Of("this Mac")
	}
	return line, nil
}

// invariant: a book is trusted only when the keychain answers with the head this Mac wrote for it; a book that is
// damaged reads as one written outside Spwn, which nothing anchors. A head or a book whose generation is below the
// highest this engine saw was put back, alone or with the other, and is refused whole, so a copy from before a
// forgetting, written back with its own head, lets no device in again while the engine runs.
func (d Devices) stand(ctx context.Context) (standing, error) {
	var s standing
	head, kept, err := d.Anchor.Read(ctx)
	if err != nil {
		s.unchecked = true
	}
	s.head, s.kept = head, kept
	document, found, err := d.Book.Get(ctx, key)
	switch {
	case err != nil && is(err, record.Damaged):
		s.book = domain.Book{Generation: domain.MaxGeneration + 1}
	case err != nil:
		return s, err
	case found:
		s.book = domain.FromDocument(document)
	}
	floor := d.seen.Load()
	switch {
	case s.book.Generation < floor:
		return s, contract.RolledBack.Of("the book at generation " + strconv.FormatUint(s.book.Generation, 10) + ", below " + strconv.FormatUint(floor, 10))
	case !s.unchecked && s.head.Generation < floor:
		return s, contract.RolledBack.Of("the head at generation " + strconv.FormatUint(s.head.Generation, 10) + ", below " + strconv.FormatUint(floor, 10))
	}
	s.changed = !s.unchecked && !s.book.Anchored(s.head, s.kept)
	if !s.unchecked && !s.changed {
		d.raise(s.book.Generation)
	}
	return s, nil
}

func (d Devices) trusted(ctx context.Context) (standing, []contract.Entry, []contract.Entry, domain.Fingerprint, error) {
	s, err := d.stand(ctx)
	if err != nil {
		return s, nil, nil, "", err
	}
	line, err := d.own(ctx)
	public, own, _ := domain.Public(line)
	var trusted, broken []contract.Entry
	for _, entry := range s.book.Devices {
		if err == nil && !s.unchecked && !s.changed && domain.Sealed(entry, public) {
			trusted = append(trusted, entry)
			continue
		}
		broken = append(broken, entry)
	}
	return s, trusted, broken, own, nil
}

func rowOf(entry contract.Entry) contract.Row {
	return contract.Row{Name: entry.Name, Fingerprint: entry.Fingerprint, Channels: slices.Clone(entry.Channels), Paired: entry.Added}
}

func rows(entries []contract.Entry) []contract.Row {
	listed := make([]contract.Row, 0, len(entries))
	for _, entry := range entries {
		listed = append(listed, rowOf(entry))
	}
	return listed
}

func (d Devices) List(ctx context.Context, _ contract.ListInput) (contract.Listing, error) {
	s, trusted, broken, own, err := d.trusted(ctx)
	if err != nil {
		return contract.Listing{}, err
	}
	return contract.Listing{Fingerprint: string(own), Changed: s.changed, Unchecked: s.unchecked, Devices: rows(trusted), Broken: rows(broken)}, nil
}

func (d Devices) Show(ctx context.Context, in contract.ShowInput) (contract.Shown, error) {
	_, trusted, _, own, err := d.trusted(ctx)
	if err != nil {
		return contract.Shown{}, err
	}
	if in.Device == "" {
		channels := append([]string{}, d.Families()...)
		slices.Sort(channels)
		return contract.Shown{This: true, Fingerprint: string(own), Channels: channels}, nil
	}
	at := slices.IndexFunc(trusted, func(entry contract.Entry) bool { return entry.Name == in.Device })
	if at < 0 {
		return contract.Shown{}, contract.Unknown.Of(in.Device)
	}
	row := rowOf(trusted[at])
	return contract.Shown{Name: row.Name, Fingerprint: row.Fingerprint, Channels: row.Channels, Paired: row.Paired}, nil
}

// invariant: a device is let in only by the owner present at this Mac: its name, its key and its channels are read
// first, then this Mac's key, then the head; the owner is asked every time, and the entry is sealed by this Mac's
// device key only once the owner accepts. The head is written before the book, so a write cut short leaves a book
// the head no longer anchors, trusted nowhere, and never a book no head vouches for. A book this Mac did not write
// starts again from nothing: none of it is ever sealed again.
func (d Devices) Pair(ctx context.Context, in contract.PairInput) (contract.Row, error) {
	if err := domain.Named(in.Name); err != nil {
		return contract.Row{}, err
	}
	fingerprint, err := domain.Read(in.Key, in.Name)
	if err != nil {
		return contract.Row{}, err
	}
	channels, err := domain.Channels(in.Channels, d.Families())
	if err != nil {
		return contract.Row{}, err
	}
	line, err := d.own(ctx)
	if err != nil {
		return contract.Row{}, err
	}
	public, own, _ := domain.Public(line)
	d.changing.Lock()
	defer d.changing.Unlock()
	s, err := d.stand(ctx)
	if err != nil {
		return contract.Row{}, err
	}
	if s.unchecked {
		return contract.Row{}, contract.Unchecked.Of(in.Name)
	}
	base := domain.Book{Generation: s.book.Generation, Devices: s.book.Devices}
	if s.changed {
		base = domain.Book{}
	}
	entry := contract.Entry{Name: in.Name, Fingerprint: string(fingerprint), Channels: channels, Added: d.Clock.Now().UTC().Truncate(time.Second).Format(time.RFC3339)}
	next, err := base.Admit(entry, own, public)
	if err != nil {
		return contract.Row{}, err
	}
	switch d.Presence.Ask(ctx, "let "+in.Name+" ("+string(fingerprint)+") into this Mac by "+strings.Join(channels, ", ")) {
	case gateway.Accepted:
	case gateway.Declined:
		return contract.Row{}, contract.PresenceRefused.Of(in.Name)
	default:
		return contract.Row{}, contract.NoPresence.Of(in.Name)
	}
	signature, err := d.Key.Sign(ctx, domain.Message(entry))
	if err != nil {
		return contract.Row{}, contract.NoKey.Because("this Mac", err)
	}
	entry.Seal = base64.StdEncoding.EncodeToString(signature)
	next.Devices[len(next.Devices)-1] = entry
	next.Generation = domain.Next(max(s.head.Generation, min(s.book.Generation, domain.MaxGeneration)))
	if err := d.write(ctx, next); err != nil {
		return contract.Row{}, err
	}
	return rowOf(entry), nil
}

// invariant: a forgotten device reaches nothing from the write on: its entry leaves the book, and the head moves,
// so a copy of the book from before the forgetting, written back, is anchored by no head and trusted nowhere.
func (d Devices) Forget(ctx context.Context, in contract.ForgetInput) (contract.Forgot, error) {
	d.changing.Lock()
	defer d.changing.Unlock()
	s, err := d.stand(ctx)
	if err != nil {
		return contract.Forgot{}, err
	}
	if s.unchecked {
		return contract.Forgot{}, contract.Unchecked.Of(in.Device)
	}
	if s.changed {
		return contract.Forgot{}, contract.Unknown.Of(in.Device)
	}
	next, forgot := s.book.Forget(in.Device)
	if !forgot {
		return contract.Forgot{}, contract.Unknown.Of(in.Device)
	}
	next.Generation = domain.Next(s.head.Generation)
	if err := d.write(ctx, next); err != nil {
		return contract.Forgot{}, err
	}
	return contract.Forgot{Name: in.Device}, nil
}

func (d Devices) write(ctx context.Context, next domain.Book) error {
	if err := d.Anchor.Write(ctx, next.Head()); err != nil {
		return contract.Unchecked.Because("the head", err)
	}
	document, err := json.Marshal(stored{Kind: contract.BookOf.Kind, BookDocument: next.Document()})
	if err != nil {
		return err
	}
	if err := d.Book.Put(ctx, key, document); err != nil {
		return err
	}
	d.raise(next.Generation)
	return nil
}

type stored struct {
	Kind string `json:"kind"`
	contract.BookDocument
}

// invariant: a far call is answered only for a key this Mac trusts, asked again at every call, never once for a
// link: the key's fingerprint is held by a sealed entry of an anchored book, and the entry was paired for the
// channel the call is of. A book that cannot be read admits nobody. The device is known by the name this Mac gave
// it, never by one it says of itself.
func (d Devices) Admit(ctx context.Context, line, channel string) (contract.Row, error) {
	device, err := d.Recognize(ctx, line)
	if err != nil {
		return contract.Row{}, err
	}
	if !slices.Contains(device.Channels, channel) {
		return contract.Row{}, contract.ChannelOff.Of(device.Name + ": " + channel)
	}
	return device, nil
}

// invariant: a key is recognized only when a trusted entry of a book the keychain anchors holds it, whatever channels
// it was paired for, and never when it is this Mac's own.
func (d Devices) Recognize(ctx context.Context, line string) (contract.Row, error) {
	presented, err := domain.Read(line, "")
	if err != nil {
		return contract.Row{}, contract.Unpaired.Of("")
	}
	s, err := d.stand(ctx)
	if err != nil {
		return contract.Row{}, contract.Unpaired.Because(string(presented), err)
	}
	if s.unchecked || s.changed {
		return contract.Row{}, contract.Unpaired.Of(string(presented))
	}
	own, err := d.own(ctx)
	if err != nil {
		return contract.Row{}, contract.Unpaired.Of(string(presented))
	}
	public, _, _ := domain.Public(own)
	entry, held := s.book.Holder(presented, public)
	if !held {
		return contract.Row{}, contract.Unpaired.Of(string(presented))
	}
	return rowOf(entry), nil
}

// value: the public line of this Mac's device key; `device.no-key` on a Mac that holds none.
func (d Devices) Own(ctx context.Context) (string, error) {
	return d.own(ctx)
}

// invariant: this Mac signs with its device key alone, and answers the public line it signed with beside the
// signature; a Mac with no device key signs nothing.
func (d Devices) Sign(ctx context.Context, message []byte) (string, []byte, error) {
	line, err := d.own(ctx)
	if err != nil {
		return "", nil, err
	}
	signature, err := d.Key.Sign(ctx, message)
	if err != nil {
		return "", nil, contract.NoKey.Because("this Mac", err)
	}
	return line, signature, nil
}

// value: a device this Mac trusts, by the name it gave it.
func (d Devices) Named(ctx context.Context, name string) (contract.Row, error) {
	_, trusted, _, _, err := d.trusted(ctx)
	if err != nil {
		return contract.Row{}, err
	}
	at := slices.IndexFunc(trusted, func(entry contract.Entry) bool { return entry.Name == name })
	if at < 0 {
		return contract.Row{}, contract.Unknown.Of(name)
	}
	return rowOf(trusted[at]), nil
}

// invariant: the names of every device the book holds, trusted or broken: a name this Mac gave a device is never a
// name another device may use for something of its own. A book that cannot be read names none.
func (d Devices) Names(ctx context.Context) []string {
	s, err := d.stand(ctx)
	if err != nil {
		return nil
	}
	names := make([]string, 0, len(s.book.Devices))
	for _, entry := range s.book.Devices {
		names = append(names, entry.Name)
	}
	return names
}
