import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash
} from "node:crypto";

// AES-256-GCM 봉투 암호화. AI provider API 키를 DB에 안전하게 저장.
// 마스터 키는 AI_KEY_ENCRYPTION_SECRET (64자 hex = 32바이트).
// 길이/형식이 다르면 sha-256으로 derive해서라도 32바이트 키 보장.

const ALGO = "aes-256-gcm";
const IV_LEN = 12;

function getKey(): Buffer {
  const secret = process.env.AI_KEY_ENCRYPTION_SECRET;
  if (!secret) {
    throw new Error("AI_KEY_ENCRYPTION_SECRET 가 설정되지 않았습니다.");
  }
  if (/^[0-9a-fA-F]{64}$/.test(secret)) {
    return Buffer.from(secret, "hex");
  }
  return createHash("sha256").update(secret).digest();
}

export type EncryptedKey = {
  ciphertext: string; // base64
  iv: string; // base64
  tag: string; // base64
};

export function encryptKey(plaintext: string): EncryptedKey {
  const key = getKey();
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: ct.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64")
  };
}

export function decryptKey(blob: EncryptedKey): string {
  const key = getKey();
  const iv = Buffer.from(blob.iv, "base64");
  const tag = Buffer.from(blob.tag, "base64");
  const ct = Buffer.from(blob.ciphertext, "base64");
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // AES-GCM 인증 실패 → 거의 100% 환경변수 KEK 불일치
    throw new Error(
      `API 키 복호화 실패: AI_KEY_ENCRYPTION_SECRET 환경변수가 DB 등록 시점의 값과 일치하지 않습니다. ` +
        `로컬과 운영(Vercel)의 환경변수 값이 동일한지 확인하거나, /settings/ai 에서 provider 를 다시 등록하세요. (원인: ${msg})`
    );
  }
}

export function maskKey(plaintext: string): string {
  if (plaintext.length <= 8) return "••••";
  return plaintext.slice(0, 4) + "••••" + plaintext.slice(-4);
}
