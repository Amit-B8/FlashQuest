"use client"
import { useAccountData } from "@/components/account-data-provider"
import { PETS } from "@/lib/data"
export function usePets() {
  const { data, dispatch } = useAccountData()
  return {
    ownedPets: data.pets,
    buyPet: (id: string) => {
      const pet = PETS.find(p => p.id === id)
      return pet ? dispatch({ type: "purchase", kind: "pet", id, cost: pet.price, deathTime: Date.now() + 20 * 60 * 60 * 1000 }) : false
    },
    feedPet: (id: string) => dispatch({ type: "pet-care", id, cost: 10, now: Date.now(), revive: false }),
    revivePet: (id: string) => {
      const pet = PETS.find(p => p.id === id)
      return pet ? dispatch({ type: "pet-care", id, cost: Math.floor(pet.price / 2), now: Date.now(), revive: true }) : false
    },
    isPetAlive: (deathTime: number) => Date.now() < deathTime,
  }
}
