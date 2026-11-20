"use client"
import { useAccountData } from "@/components/account-data-provider"
import { AVATARS } from "@/lib/data"
export function useAvatar() {
  const { data, dispatch } = useAccountData()
  return {
    ownedAvatars: data.ownedAvatars, currentAvatar: data.currentAvatar,
    buyAvatar: (id: string) => {
      const avatar = AVATARS.find(a => a.id === id)
      return avatar ? dispatch({ type: "purchase", kind: "avatar", id, cost: avatar.cost }) : false
    },
    equipAvatar: (id: string) => dispatch({ type: "equip", kind: "avatar", id }),
  }
}
