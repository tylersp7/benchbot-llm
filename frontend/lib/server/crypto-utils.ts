import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const KEY_BASE64 = process.env.DATA_SOURCE_KEY ?? "";
const KEY = KEY_BASE64 ? Buffer.from(KEY_BASE64, "base64") : null;
const ENCRYPTION_MARKER = "__ENCRYPTED_CREDENTIALS__";

const isValidKey = (key: Buffer | null) => key && key.length === 32;

export type EncryptedBlob = {
  iv: string;
  tag: string;
  value: string;
};

const encrypt = (payload: string): EncryptedBlob => {
  const iv = randomBytes(12);
  if (!KEY) throw new Error("Encryption key missing");
  const cipher = createCipheriv("aes-256-gcm", KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(payload, "utf8"),
    cipher.final(),
  ]);
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    value: encrypted.toString("base64"),
  };
};

const decrypt = (blob: EncryptedBlob): string => {
  if (!KEY) throw new Error("Encryption key missing");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    KEY,
    Buffer.from(blob.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(blob.tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(blob.value, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
};

export const encryptCredentials = (
  payload: Record<string, unknown>
): Record<string, unknown> => {
  if (!isValidKey(KEY)) {
    return payload;
  }
  try {
    const serialized = JSON.stringify(payload);
    const encrypted = encrypt(serialized);
    return { marker: ENCRYPTION_MARKER, blob: encrypted };
  } catch {
    return payload;
  }
};

export const decryptCredentials = (
  payload: unknown
): Record<string, unknown> => {
  if (!payload || typeof payload !== "object") {
    return {};
  }
  const record = payload as Record<string, unknown>;
  if (record.marker !== ENCRYPTION_MARKER || !record.blob) {
    return record;
  }
  if (!isValidKey(KEY)) {
    return {};
  }
  try {
    const decrypted = decrypt(record.blob as EncryptedBlob);
    return JSON.parse(decrypted);
  } catch {
    return {};
  }
};

export const areCredentialsEncrypted = (payload: unknown): boolean =>
  typeof payload === "object" &&
  payload !== null &&
  (payload as Record<string, unknown>).marker === ENCRYPTION_MARKER;
