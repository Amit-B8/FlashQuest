// Keep image validation usable in both browser uploads and synchronous backup parsing.
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",")
export const MAX_IMAGE_BYTES = 500_000
export const MAX_IMAGE_DIMENSION = 2048
export const MAX_SET_IMAGE_BYTES = 1_000_000
export const MAX_TOTAL_IMAGE_BYTES = 1_500_000
export const MAX_SAVE_CHARACTERS = 2_000_000 // ~4 MB in UTF-16, leaving room for other device settings.
export const MAX_BACKUP_BYTES = 8_000_000
const unsupported = "Use a PNG, JPEG, WebP, or GIF image. SVG images and remote image links are not supported."

export function inspectImage(value: string): { bytes: number; width: number; height: number } {
  if (value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 32) throw new Error("Each image must be 500 KB or smaller.")
  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]*={0,2})$/.exec(value)
  if (!match || !match[2] || match[2].length % 4 !== 0) throw new Error(unsupported)
  const binary = atob(match[2])
  if (binary.length > MAX_IMAGE_BYTES) throw new Error("Each image must be 500 KB or smaller.")
  if (btoa(binary) !== match[2]) throw new Error("This image has invalid encoded data.")
  const data = Uint8Array.from(binary, char => char.charCodeAt(0))
  const view = new DataView(data.buffer)
  const ascii = (start: number, length: number) => binary.slice(start, start + length)
  let width = 0, height = 0
  if (match[1] === "image/png" && data.length >= 33 && ascii(0, 8) === "\x89PNG\r\n\x1a\n" && view.getUint32(8) === 13 && ascii(12, 4) === "IHDR") {
    width = view.getUint32(16); height = view.getUint32(20)
  } else if (match[1] === "image/gif" && data.length >= 14 && ["GIF87a", "GIF89a"].includes(ascii(0, 6)) && data[data.length - 1] === 0x3b) {
    width = view.getUint16(6, true); height = view.getUint16(8, true)
  } else if (match[1] === "image/jpeg" && data.length >= 4 && data[0] === 0xff && data[1] === 0xd8 && data[data.length - 2] === 0xff && data[data.length - 1] === 0xd9) {
    let offset = 2
    while (offset + 4 <= data.length) {
      if (data[offset++] !== 0xff) break
      while (data[offset] === 0xff) offset++
      const marker = data[offset++]
      if (marker === 0xda || marker === 0xd9) break
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
      if (offset + 2 > data.length) break
      const length = view.getUint16(offset)
      if (length < 2 || offset + length > data.length) break
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) && length >= 8) {
        height = view.getUint16(offset + 3); width = view.getUint16(offset + 5); break
      }
      offset += length
    }
  } else if (match[1] === "image/webp" && data.length >= 26 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP" && view.getUint32(4, true) + 8 === data.length) {
    const chunk = ascii(12, 4)
    const length = view.getUint32(16, true)
    if (20 + length <= data.length) {
      if (chunk === "VP8X" && length === 10) {
        width = 1 + data[24] + (data[25] << 8) + (data[26] << 16)
        height = 1 + data[27] + (data[28] << 8) + (data[29] << 16)
      } else if (chunk === "VP8 " && length >= 10 && ascii(23, 3) === "\x9d\x01\x2a") {
        width = view.getUint16(26, true) & 0x3fff; height = view.getUint16(28, true) & 0x3fff
      } else if (chunk === "VP8L" && length >= 5 && data[20] === 0x2f) {
        const bits = view.getUint32(21, true)
        width = (bits & 0x3fff) + 1; height = ((bits >>> 14) & 0x3fff) + 1
      }
    }
  }
  if (!width || !height) throw new Error("This file is not a valid image of the selected type.")
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) throw new Error("Resize images to 2048 x 2048 pixels or smaller before adding them.")
  return { bytes: data.length, width, height }
}

export function decodeImage(value: string): Promise<void> {
  inspectImage(value) // Check dimensions before asking the browser to allocate pixels.
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timeout = setTimeout(() => finish(new Error("This image could not be read. Try another image.")), 10000)
    const finish = (error?: Error) => {
      clearTimeout(timeout)
      image.onload = image.onerror = null
      image.src = ""
      if (error) reject(error); else resolve()
    }
    image.onload = () => finish(image.naturalWidth > MAX_IMAGE_DIMENSION || image.naturalHeight > MAX_IMAGE_DIMENSION ? new Error("Resize images to 2048 x 2048 pixels or smaller.") : undefined)
    image.onerror = () => finish(new Error("This image is damaged or cannot be read. Try another image."))
    image.src = value
  })
}
export async function readRasterImage(file: File): Promise<string> {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error(unsupported)
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Each image must be 500 KB or smaller.")
  const value = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reader.onabort = () => reject(new Error("The image could not be read. Please select it again."))
    reader.readAsDataURL(file)
  })
  await decodeImage(value)
  return value
}
