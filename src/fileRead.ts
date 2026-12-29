// Windows WebKit can intermittently report NotFoundError for an unchanged
// file extracted with a whole-second timestamp. Retry only that condition
// against the same immutable File. Never reopen a path or reuse partial bytes.
export function retrySnapshot(file: unknown, error: unknown, attempts: number) {
  return (
    attempts < 24 &&
    error instanceof DOMException &&
    error.name === 'NotFoundError' &&
    file instanceof File &&
    file.lastModified % 1000 === 0
  )
}

export async function readSnapshot(file: Pick<File, 'size' | 'arrayBuffer'>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await file.arrayBuffer()
    } catch (error) {
      if (!retrySnapshot(file, error, attempt)) throw error
    }
  }
}
