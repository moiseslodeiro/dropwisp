import base64
import hashlib
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

PBKDF2_ITERATIONS = 600_000
CHECK_TOKEN = b"temp-share-check"


def derive_key(password: str, salt: bytes, iterations: int = PBKDF2_ITERATIONS) -> bytes:
    # Bound the work factor so corrupted/malicious metadata cannot cause a DoS.
    rounds = max(100_000, min(int(iterations), 1_000_000))
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, rounds, dklen=32)


def b64_encode(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def b64_decode(data: str) -> bytes:
    return base64.b64decode(data.encode("ascii"))


def encrypt_to_bytes(key: bytes, plaintext: bytes) -> bytes:
    nonce = os.urandom(12)
    ciphertext = AESGCM(key).encrypt(nonce, plaintext, None)
    return nonce + ciphertext


def decrypt_from_bytes(key: bytes, payload: bytes) -> bytes:
    nonce = payload[:12]
    ciphertext = payload[12:]
    return AESGCM(key).decrypt(nonce, ciphertext, None)


def encrypt_to_b64(key: bytes, plaintext: bytes) -> str:
    return b64_encode(encrypt_to_bytes(key, plaintext))


def decrypt_from_b64(key: bytes, payload: str) -> bytes:
    return decrypt_from_bytes(key, b64_decode(payload))
