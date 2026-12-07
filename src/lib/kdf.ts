// HKDF salt for the server keys (marketplace key, sealed-rules key, cookie key).
// It is the project's original codename and must never change: the marketplace key derived
// from it is the Transfer Delegate of listed assets and the update authority of every licence,
// and the sealed-rules key decrypts every private strategy already minted.
export const KDF_SALT = "slime-strategies";
