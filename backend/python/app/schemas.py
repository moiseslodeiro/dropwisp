from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field

MAX_E2EE_CIPHERTEXT_B64_LENGTH = 256 * 1024 * 1024
# NIST SP 800-63B recommends a minimum of 8 characters. Downloads still accept
# shorter passwords so links created before the policy change remain usable.
MIN_PASSWORD_LENGTH = 8
MIN_DOWNLOAD_PASSWORD_LENGTH = 1


class ApiErrorBody(BaseModel):
    code: str
    message: str


class ApiErrorResponse(BaseModel):
    error: ApiErrorBody


class UploadConfigResponse(BaseModel):
    min_retention_minutes: int
    max_retention_minutes: int
    max_file_size_mb: int


class CreateUploadRequest(BaseModel):
    fileName: str = Field(min_length=1, max_length=255)
    retentionMinutes: int
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=1024)
    deleteWhenDownloaded: bool = False


class CreateUploadResponse(BaseModel):
    upload_id: str
    short_url: str
    chunk_strategy: str


class DownloadRequest(BaseModel):
    password: str = Field(min_length=MIN_DOWNLOAD_PASSWORD_LENGTH, max_length=1024)


class DownloadResponse(BaseModel):
    download_id: str
    encoded_payload: str
    content_type: str
    file_name: str
    expires_at: datetime


class E2EEKdf(BaseModel):
    salt_b64: str = Field(min_length=1, max_length=256)
    iterations: int = Field(ge=100_000, le=1_000_000)


class E2EEEnc(BaseModel):
    nonce_b64: str = Field(min_length=1, max_length=64)
    ciphertext_b64: str = Field(min_length=1, max_length=MAX_E2EE_CIPHERTEXT_B64_LENGTH)


class E2EEUploadRequest(BaseModel):
    retention_minutes: int
    content_type: str = Field(min_length=1, max_length=255)
    delete_when_downloaded: bool = False
    kdf: E2EEKdf
    enc: E2EEEnc
    file_name_enc: E2EEEnc
    # SHA-256 hex digest of the client-generated deletion token.
    delete_token_hash: Optional[str] = Field(default=None, min_length=64, max_length=64)
    # Deletion token encrypted client-side with the file key.
    delete_token_enc: Optional[E2EEEnc] = None


class E2EEDownloadResponse(BaseModel):
    download_id: str
    content_type: str
    expires_at: datetime
    kdf: E2EEKdf
    enc: E2EEEnc
    file_name_enc: E2EEEnc
    # The token is only sent encrypted; the server never learns it on download.
    delete_token_enc: Optional[E2EEEnc] = None


class E2EEDownloadCompleteRequest(BaseModel):
    delete_token: str = Field(min_length=16, max_length=512)
