"use client"
import { useEffect, useRef, useState } from "react"
import { readRasterImage } from "@/lib/image-validation"
import { validationMessage } from "@/lib/validation"

export function useImageUpload(setImage: (value: string | undefined) => void) {
  const request = useRef(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { request.current++ }, [])
  const cancel = () => { request.current++; setBusy(false) }
  const select = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (!file) return
    const id = ++request.current
    setBusy(true)
    try {
      const image = await readRasterImage(file)
      if (id === request.current) setImage(image)
    } catch (error) {
      if (id === request.current) alert(validationMessage(error))
    } finally {
      if (id === request.current) setBusy(false)
    }
  }
  return { select, cancel, busy }
}
