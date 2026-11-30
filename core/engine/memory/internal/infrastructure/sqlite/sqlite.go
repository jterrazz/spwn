package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"os"
	"strconv"
	"strings"

	"golang.org/x/sys/unix"
	_ "modernc.org/sqlite"

	"spwn.sh/core/engine/memory/contract"
	"spwn.sh/core/kernel/record"
)

// value: the name of the memory in the folder the engine holds, and the names the database keeps beside it.
const File = "memory.db"

var companions = []string{File + "-wal", File + "-shm", File + "-journal"}

// value: the name the copy of the memory takes before a chain runs on it: the number of the shape it holds.
func Before(number int) string { return File + ".before-" + strconv.Itoa(number) }

// value: the memory of the engine: one database file, one table of rows.
type Shelf struct {
	db *sql.DB
}

type identity struct {
	dev uint64
	ino uint64
}

func of(st unix.Stat_t) identity { return identity{dev: uint64(st.Dev), ino: st.Ino} }

// invariant: the memory is opened in the folder the engine holds by its descriptor and works in, and in no other:
// the folder the process works in must be that folder, by its device and number. Each file of the memory, and each
// one the database keeps beside it, is read through the descriptor with no link followed, and must be a regular file
// of its owner alone, with one name; the memory is made through the descriptor at 0600 when it is missing, then opened
// by its bare name, so no path is resolved, and read again through the descriptor once open: the file the database
// opened is the one checked. A memory of a newer shape is refused before anything is written to it. Then the chain
// runs, in one step, on a copy made beside first.
func Open(ctx context.Context, folder int, chain []contract.Step) (*Shelf, error) {
	var held, here unix.Stat_t
	if err := unix.Fstat(folder, &held); err != nil {
		return nil, contract.Unopened.Because(File, err)
	}
	if err := unix.Stat(".", &here); err != nil || of(here) != of(held) {
		return nil, contract.Foreign.Of(File + ": the engine does not work in the folder it holds")
	}
	for _, name := range append([]string{File}, companions...) {
		if refused := own(folder, name, true); refused != nil {
			return nil, refused
		}
	}
	made, refused := opened(folder)
	if refused != nil {
		return nil, refused
	}
	db, err := sql.Open("sqlite", "file:"+File+"?_pragma=busy_timeout(10000)&_pragma=synchronous(FULL)&_pragma=trusted_schema(OFF)&_txlock=immediate")
	if err != nil {
		return nil, contract.Unopened.Because(File, err)
	}
	db.SetMaxOpenConns(connections)
	db.SetMaxIdleConns(connections)
	db.SetConnMaxIdleTime(0)
	db.SetConnMaxLifetime(0)
	shelf := &Shelf{db: db}
	if err := shelf.warm(ctx); err != nil {
		_ = db.Close()
		return nil, contract.Unopened.Because(File, err)
	}
	if err := shelf.ready(ctx, folder, made, chain); err != nil {
		_ = db.Close()
		return nil, err
	}
	return shelf, nil
}

func (s *Shelf) Close() error { return s.db.Close() }

// value: how many connections the memory holds: one writer at a time, and readers beside it.
const connections = 4

// invariant: every connection the memory will use is opened before the file is checked again, and kept for its life,
// so no connection opens the name after the check.
func (s *Shelf) warm(ctx context.Context) error {
	held := make([]*sql.Conn, 0, connections)
	defer func() {
		for _, conn := range held {
			_ = conn.Close()
		}
	}()
	for range connections {
		conn, err := s.db.Conn(ctx)
		if err != nil {
			return err
		}
		held = append(held, conn)
		if err := conn.PingContext(ctx); err != nil {
			return err
		}
	}
	return nil
}

// invariant: a name in the folder is a regular file of its owner alone with one name, or nothing; anything else is
// refused and left as it is.
func own(folder int, name string, missing bool) error {
	var st unix.Stat_t
	err := unix.Fstatat(folder, name, &st, unix.AT_SYMLINK_NOFOLLOW)
	switch {
	case errors.Is(err, unix.ENOENT) && missing:
		return nil
	case err != nil:
		return contract.Unopened.Because(name, err)
	case st.Mode&unix.S_IFMT != unix.S_IFREG || st.Uid != uint32(os.Getuid()) || st.Nlink != 1 || st.Mode&0o077 != 0:
		return contract.Foreign.Of(name + ": not a file of the memory's own")
	}
	return nil
}

func opened(folder int) (identity, error) {
	fd, err := unix.Openat(folder, File, unix.O_RDWR|unix.O_CREAT|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0o600)
	if errors.Is(err, unix.ELOOP) {
		return identity{}, contract.Foreign.Of(File + ": a link")
	}
	if err != nil {
		return identity{}, contract.Unopened.Because(File, err)
	}
	defer unix.Close(fd)
	var st unix.Stat_t
	if err := unix.Fstat(fd, &st); err != nil {
		return identity{}, contract.Unopened.Because(File, err)
	}
	if st.Mode&unix.S_IFMT != unix.S_IFREG || st.Uid != uint32(os.Getuid()) || st.Nlink != 1 || st.Mode&0o077 != 0 {
		return identity{}, contract.Foreign.Of(File + ": not a file of the memory's own")
	}
	return of(st), nil
}

func (s *Shelf) ready(ctx context.Context, folder int, made identity, chain []contract.Step) error {
	head := 0
	if len(chain) > 0 {
		head = chain[len(chain)-1].Number
	}
	var number int
	if err := s.db.QueryRowContext(ctx, "PRAGMA user_version").Scan(&number); err != nil {
		return contract.Unopened.Because(File, err)
	}
	var st unix.Stat_t
	if err := unix.Fstatat(folder, File, &st, unix.AT_SYMLINK_NOFOLLOW); err != nil || of(st) != made {
		return contract.Foreign.Of(File + ": the file opened is not the one checked")
	}
	if number > head {
		return contract.Newer.Of(File + ": shape " + strconv.Itoa(number) + ", and this build reads " + strconv.Itoa(head))
	}
	var tables int
	if err := s.db.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_schema WHERE name = 'row'").Scan(&tables); err != nil {
		return contract.Unopened.Because(File, err)
	}
	if _, err := s.db.ExecContext(ctx, "PRAGMA journal_mode=WAL"); err != nil {
		return contract.Unopened.Because(File, err)
	}
	for _, name := range companions {
		if refused := own(folder, name, true); refused != nil {
			return refused
		}
	}
	if tables == 0 {
		return s.step(ctx, func(tx *sql.Tx) error {
			if _, err := tx.ExecContext(ctx, "CREATE TABLE row (store TEXT NOT NULL, key TEXT NOT NULL, document BLOB NOT NULL, PRIMARY KEY (store, key)) WITHOUT ROWID"); err != nil {
				return contract.Unopened.Because(File, err)
			}
			return shaped(ctx, tx, head)
		})
	}
	if number == head {
		return nil
	}
	if refused := s.copied(ctx, folder, number); refused != nil {
		return refused
	}
	return s.step(ctx, func(tx *sql.Tx) error {
		for _, step := range chain {
			if step.Number <= number {
				continue
			}
			if err := step.Change(ctx, rows{tx: tx}); err != nil {
				return contract.StepFailed.Because("step "+strconv.Itoa(step.Number)+", "+step.Says, err)
			}
		}
		return shaped(ctx, tx, head)
	})
}

func shaped(ctx context.Context, tx *sql.Tx, number int) error {
	if _, err := tx.ExecContext(ctx, "PRAGMA user_version = "+strconv.Itoa(number)); err != nil {
		return contract.Unopened.Because(File, err)
	}
	return nil
}

// invariant: the copy of a memory before a chain runs is made once per shape, beside it: its file is made through
// the descriptor at 0600, then filled by the database; a copy already there of that shape, filled, is kept as it is.
func (s *Shelf) copied(ctx context.Context, folder, number int) error {
	before := Before(number)
	if refused := own(folder, before, true); refused != nil {
		return refused
	}
	fd, err := unix.Openat(folder, before, unix.O_RDWR|unix.O_CREAT|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0o600)
	if err != nil {
		return contract.Unopened.Because(before, err)
	}
	var st unix.Stat_t
	err = unix.Fstat(fd, &st)
	_ = unix.Close(fd)
	switch {
	case err != nil:
		return contract.Unopened.Because(before, err)
	case st.Size > 0:
		return own(folder, before, false)
	}
	if _, err := s.db.ExecContext(ctx, "VACUUM INTO '"+before+"'"); err != nil {
		return contract.Unopened.Because(before, err)
	}
	return own(folder, before, false)
}

func (s *Shelf) step(ctx context.Context, change func(tx *sql.Tx) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := change(tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

type rows struct {
	tx *sql.Tx
}

func (r rows) List(ctx context.Context, store string) ([]record.Row, error) {
	return listed(r.tx.QueryContext(ctx, "SELECT store, key, document FROM row WHERE store = ? ORDER BY key", store))
}

func (r rows) Put(ctx context.Context, store, key string, document []byte) error {
	_, err := r.tx.ExecContext(ctx, upsert, store, key, document)
	return err
}

func (r rows) Delete(ctx context.Context, store, key string) error {
	_, err := r.tx.ExecContext(ctx, "DELETE FROM row WHERE store = ? AND key = ?", store, key)
	return err
}

const upsert = "INSERT INTO row (store, key, document) VALUES (?, ?, ?) ON CONFLICT (store, key) DO UPDATE SET document = excluded.document"

func listed(found *sql.Rows, err error) ([]record.Row, error) {
	if err != nil {
		return nil, err
	}
	defer found.Close()
	read := []record.Row{}
	for found.Next() {
		var row record.Row
		if err := found.Scan(&row.Store, &row.Key, &row.Document); err != nil {
			return nil, err
		}
		read = append(read, row)
	}
	return read, found.Err()
}

func (s *Shelf) Put(ctx context.Context, store, key string, document []byte) error {
	_, err := s.db.ExecContext(ctx, upsert, store, key, document)
	return err
}

func (s *Shelf) Get(ctx context.Context, store, key string) ([]byte, bool, error) {
	var document []byte
	err := s.db.QueryRowContext(ctx, "SELECT document FROM row WHERE store = ? AND key = ?", store, key).Scan(&document)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, false, nil
	}
	return document, err == nil, err
}

func (s *Shelf) List(ctx context.Context, store string) ([]record.Row, error) {
	return listed(s.db.QueryContext(ctx, "SELECT store, key, document FROM row WHERE store = ? ORDER BY key", store))
}

func (s *Shelf) All(ctx context.Context) ([]record.Row, error) {
	return listed(s.db.QueryContext(ctx, "SELECT store, key, document FROM row ORDER BY store, key"))
}

func (s *Shelf) Delete(ctx context.Context, store, key string) error {
	_, err := s.db.ExecContext(ctx, "DELETE FROM row WHERE store = ? AND key = ?", store, key)
	return err
}

func (s *Shelf) Amend(ctx context.Context, store, key string, change func([]byte, bool) ([]byte, error)) error {
	return s.step(ctx, func(tx *sql.Tx) error {
		var current []byte
		err := tx.QueryRowContext(ctx, "SELECT document FROM row WHERE store = ? AND key = ?", store, key).Scan(&current)
		found := err == nil
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return err
		}
		next, err := change(current, found)
		if err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, upsert, store, key, next)
		return err
	})
}

func (s *Shelf) Rekey(ctx context.Context, from, to string, stores []string, change func(string, []byte) ([]byte, error)) error {
	return s.step(ctx, func(tx *sql.Tx) error {
		for _, store := range stores {
			var current []byte
			err := tx.QueryRowContext(ctx, "SELECT document FROM row WHERE store = ? AND key = ?", store, from).Scan(&current)
			if errors.Is(err, sql.ErrNoRows) {
				continue
			}
			if err != nil {
				return err
			}
			var held int
			if err := tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM row WHERE store = ? AND key = ?", store, to).Scan(&held); err != nil {
				return err
			}
			if held > 0 {
				return record.Held.Of(store + "/" + to)
			}
			next, err := change(store, current)
			if err != nil {
				return err
			}
			if _, err := tx.ExecContext(ctx, "DELETE FROM row WHERE store = ? AND key = ?", store, from); err != nil {
				return err
			}
			if _, err := tx.ExecContext(ctx, upsert, store, to, next); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *Shelf) Empty(ctx context.Context, stores ...string) error {
	if len(stores) == 0 {
		return nil
	}
	held := make([]any, len(stores))
	for i, store := range stores {
		held[i] = store
	}
	_, err := s.db.ExecContext(ctx, "DELETE FROM row WHERE store IN (?"+strings.Repeat(", ?", len(stores)-1)+")", held...)
	return err
}
