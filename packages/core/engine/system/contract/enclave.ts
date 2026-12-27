// value: what an act of the enclave answers: its value, or the framework's number for why not, below zero.
export type Kept<Value> = { readonly status: number } | { readonly value: Value };

// value: what the owner answered the sheet of this Mac: he was recognised, he refused, or nobody could be asked.
export type Asked = 'absent' | 'accepted' | 'declined';

// value: the enclave's acts of the door: a key made in the Secure Enclave of this Mac, answered as the enclave's own
// wrapping of it, which the program keeps and only that enclave can use; the public point of the key a wrapping names,
// answered once the enclave proved it holds it; a message's SHA-256 signed by it, in ASN.1; and the sheet that asks
// the owner, Touch ID or the account's password, a new one each time. An act the enclave refuses answers the
// framework's number below zero (errSecUnimplemented -4 where no enclave is); the private half is never answered.
export type EnclaveDoor = {
    readonly ask: (reason: string) => Promise<Asked>;
    readonly create: () => Promise<Kept<Uint8Array>>;
    readonly public: (wrapping: Uint8Array) => Promise<Kept<Uint8Array>>;
    readonly sign: (wrapping: Uint8Array, message: Uint8Array) => Promise<Kept<Uint8Array>>;
};
