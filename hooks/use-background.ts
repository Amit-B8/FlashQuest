"use client"
import { useAccountData } from "@/components/account-data-provider"
import { BACKGROUNDS } from "@/lib/data"
export function useBackground() {
  const { data, dispatch } = useAccountData()
  return {
    ownedBackgrounds: data.ownedBackgrounds, activeBackground: data.activeBackground,
    buyBackground: (id: string) => {
      const background = BACKGROUNDS.find(b => b.id === id)
      return background ? dispatch({ type: "purchase", kind: "background", id, cost: background.cost }) : false
    },
    equipBackground: (id: string) => dispatch({ type: "equip", kind: "background", id }),
  }
}
