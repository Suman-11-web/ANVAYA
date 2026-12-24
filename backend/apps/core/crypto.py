"""
Authenticated encryption utilities using cryptography.fernet (AES-128-CBC + HMAC-SHA256).
Never uses homemade cryptography. Never returns decrypted secrets to browser responses.
"""
import base64
import hashlib
import os
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


import sys


def _get_fernet() -> Fernet:
    env_key = os.environ.get("ANVAYA_ENCRYPTION_KEY", "").strip()
    if env_key:
        return Fernet(env_key.encode("utf-8"))
    if getattr(settings, "DEBUG", False) or getattr(settings, "ANVAYA_HOSTING_ENV", "") == "local_dev" or "test" in sys.argv:
        digest = hashlib.sha256(f"anvaya-dev-fernet-{settings.BASE_DIR}".encode("utf-8")).digest()
        return Fernet(base64.urlsafe_b64encode(digest))
    raise RuntimeError("ANVAYA_ENCRYPTION_KEY must be configured in production.")


def encrypt_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    if not ciphertext:
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        return ""


def mask_secret(plaintext: str) -> str:
    if not plaintext:
        return ""
    if len(plaintext) <= 8:
        return "••••"
    return f"{plaintext[:4]}••••{plaintext[-4:]}"
