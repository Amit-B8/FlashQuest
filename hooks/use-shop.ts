"use client"
import { useAccountData } from "@/components/account-data-provider"
export function useShop() {
  const { data, dispatch } = useAccountData()
  return {
    unlockedGames: data.unlockedGames,
    unlockGame: (id: string) => {
      const cost = id === "memory-game" ? 10 : id === "wanted-game" ? 15 : undefined
      return cost === undefined ? false : dispatch({ type: "purchase", kind: "game", id, cost })
    },
    lockGame: (id: string) => dispatch({ type: "lock-game", id }),
  }
}
