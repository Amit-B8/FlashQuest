// Keep multi-key updates together, restoring previous values if storage fills up.
export function writeLocalSave(values: Record<string, string | null>, storage: Storage = localStorage) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, storage.getItem(key)]))
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
    }
  } catch (error) {
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
    }
    throw error
  }
}

