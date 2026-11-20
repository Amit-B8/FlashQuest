"use client"
import { useAccountData } from "@/components/account-data-provider"
export function useCoins() {
  const { data, dispatch } = useAccountData()
  return { coins: data.coins, addCoins: (amount: number) => dispatch({ type: "coins", amount }), removeCoins: (amount: number) => dispatch({ type: "coins", amount: -amount }) }
}
