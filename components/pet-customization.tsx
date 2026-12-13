"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { PetStatus } from "@/hooks/use-pets"

export const ACCESSORIES = [
  { id: "none", label: "No accessory", icon: "", xp: 0 },
  { id: "bow", label: "Bow", icon: "🎀", xp: 200 },
  { id: "star", label: "Star", icon: "⭐", xp: 500 },
  { id: "crown", label: "Crown", icon: "👑", xp: 1000 },
] as const

export function PetCustomization({ pet, xp, onSave }: {
  pet: PetStatus; xp: number; onSave: (id: string, name: string, accessory: PetStatus["accessory"]) => boolean
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(pet.name || "")
  const [accessory, setAccessory] = useState<PetStatus["accessory"]>(pet.accessory || "none")
  const [error, setError] = useState("")
  if (!editing) return <Button size="sm" variant="ghost" className="mt-2" onClick={() => {
    setName(pet.name || ""); setAccessory(pet.accessory || "none"); setEditing(true)
  }}>Customize</Button>
  return <form className="mt-3 space-y-2 w-52 rounded-xl bg-white p-3 border shadow-sm text-left" onSubmit={e => {
    e.preventDefault()
    if (onSave(pet.id, name, accessory)) setEditing(false)
    else setError("Could not save. Please try again.")
  }}>
    <label htmlFor={"pet-name-" + pet.id} className="text-sm font-semibold">Pet name</label>
    <Input id={"pet-name-" + pet.id} value={name} maxLength={24} placeholder="Use default name" onChange={e => setName(e.target.value)} />
    <label htmlFor={"pet-style-" + pet.id} className="text-sm font-semibold">Accessory</label>
    <select id={"pet-style-" + pet.id} className="w-full rounded-md border p-2 text-sm bg-white" value={accessory} onChange={e => setAccessory(e.target.value as PetStatus["accessory"])}>
      {ACCESSORIES.map(a => <option key={a.id} value={a.id} disabled={xp < a.xp}>{a.icon} {a.label}{xp < a.xp ? " · " + a.xp + " XP" : ""}</option>)}
    </select>
    <p className="text-xs text-slate-500">Earn study XP to unlock accessories for free.</p>
    <div className="flex gap-2"><Button size="sm" type="submit">Save</Button><Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </form>
}

