"use client"

import { useState, useEffect } from "react"
import { PETS } from "@/lib/data"
import { writeLocalSave } from "@/lib/local-save"

export type PetStatus = { id: string; deathTime: number; name?: string; accessory?: "none" | "bow" | "crown" | "star" }
const KEY = "flashquest-pets"
const LIFESPAN = 20 * 60 * 60 * 1000
function readPets(): PetStatus[] {
  const pets = JSON.parse(localStorage.getItem(KEY) || "[]")
  if (!Array.isArray(pets) || pets.some(p => !p || typeof p.id !== "string" || !Number.isFinite(p.deathTime))) {
    throw new Error("Pet data could not load.")
  }
  return pets
}

export function usePets() {
  const [ownedPets, setOwnedPets] = useState<PetStatus[]>([])
  const [error, setError] = useState("")
  useEffect(() => {
    const load = () => {
      try { setOwnedPets(readPets()); setError("") }
      catch { setError("Pets could not load. Export a backup before changing browser data.") }
    }
    load()
    window.addEventListener("pets-updated", load)
    window.addEventListener("storage", load)
    return () => {
      window.removeEventListener("pets-updated", load)
      window.removeEventListener("storage", load)
    }
  }, [])

  // Read the latest balance and save both changes outside React's state updater.
  const changePets = (cost: number, change: (pets: PetStatus[]) => PetStatus[] | null) => {
    try {
      const pets = change(readPets())
      if (!pets) return false
      const coins = Number(localStorage.getItem("flashquest-coins") || 0)
      if (!Number.isSafeInteger(coins) || coins < cost) { alert("Not enough coins!"); return false }
      writeLocalSave({ [KEY]: JSON.stringify(pets), "flashquest-coins": String(coins - cost) })
      setOwnedPets(pets)
      setError("")
      window.dispatchEvent(new Event("coins-updated"))
      window.dispatchEvent(new Event("pets-updated"))
      return true
    } catch {
      setError("Pet changes could not save. Check available browser storage.")
      return false
    }
  }
  const buyPet = (id: string) => {
    const pet = PETS.find(p => p.id === id)
    return pet ? changePets(pet.price, pets => pets.some(p => p.id === id) ? null : [...pets, { id, deathTime: Date.now() + LIFESPAN }]) : false
  }
  const feedPet = (id: string) => changePets(10, pets =>
    pets.some(p => p.id === id && p.deathTime > Date.now()) ?
      pets.map(p => p.id === id ? { ...p, deathTime: p.deathTime + 30 * 60 * 1000 } : p) : null)
  const revivePet = (id: string) => {
    const pet = PETS.find(p => p.id === id)
    return pet ? changePets(Math.floor(pet.price / 2), pets =>
      pets.some(p => p.id === id && p.deathTime <= Date.now()) ?
        pets.map(p => p.id === id ? { ...p, deathTime: Date.now() + LIFESPAN } : p) : null) : false
  }
  const customizePet = (id: string, name: string, accessory: PetStatus["accessory"]) => {
    const cleanName = name.trim().slice(0, 24)
    if (!["none", "bow", "crown", "star"].includes(accessory || "none")) return false
    return changePets(0, pets => pets.some(p => p.id === id) ?
      pets.map(p => p.id === id ? { ...p, name: cleanName, accessory } : p) : null)
  }
  return { ownedPets, error, customizePet, buyPet, feedPet, revivePet, isPetAlive: (deathTime: number) => Date.now() < deathTime }
}

