MIN_CHUNK_SIZE_BYTES = 64 * 1024
SMALL_FILE_THRESHOLD_BYTES = 1024 * 1024
SMALL_FILE_TARGET_PIECES = 4
LARGE_FILE_CHUNK_SIZE_BYTES = 4 * 1024 * 1024
DEFAULT_CONTENT_TYPE = "application/octet-stream"


def choose_chunk_size(file_size: int) -> int:
    if file_size <= SMALL_FILE_THRESHOLD_BYTES:
        target_size = (file_size + SMALL_FILE_TARGET_PIECES - 1) // SMALL_FILE_TARGET_PIECES
        return max(MIN_CHUNK_SIZE_BYTES, target_size)

    return LARGE_FILE_CHUNK_SIZE_BYTES


def chunk_count(file_size: int, chunk_size: int) -> int:
    return (file_size + chunk_size - 1) // chunk_size


def iter_chunk_ranges(file_size: int, chunk_size: int):
    offset = 0
    while offset < file_size:
        yield offset
        offset += chunk_size
