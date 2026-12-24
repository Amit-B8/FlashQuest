"use client"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ArrowLeft, Trophy, Gamepad2, User, Palette, Check, Leaf } from "lucide-react" // Added Leaf icon
import { useCoins } from "@/hooks/use-coins"
import { useShop } from "@/hooks/use-shop"
import { useAvatar } from "@/hooks/use-avatar"
import { useBackground } from "@/hooks/use-background"
import { usePets } from "@/hooks/use-pets" // 1. Import usePets

// IMPORT DATA
import { AVATARS, BACKGROUNDS, PETS } from "@/lib/data" // 2. Import PETS data

type ShopProps = {
  onBack: () => void
  onPlayGame: (game: string) => void
}

const GAMES = [
  { id: "memory-game", name: "Memory Match", description: "Classic card game", cost: 10, icon: "🎴" },
  { id: "wanted-game", name: "Wanted!", description: "Find the hidden emoji in 15s!", cost: 15, icon: "🔍" },
]

export function Shop({ onBack, onPlayGame }: ShopProps) {
  const { coins, removeCoins } = useCoins()
  const { unlockedGames, unlockGame, lockGame } = useShop()
  const { ownedAvatars, currentAvatar, buyAvatar, equipAvatar } = useAvatar()
  const { ownedBackgrounds, activeBackground, buyBackground, equipBackground } = useBackground()
  const { ownedPets, buyPet } = usePets() // 3. Use the Pets hook

  const handlePurchaseGame = (id: string, cost: number) => {
    if (coins >= cost && !unlockedGames.includes(id)) {
      removeCoins(cost); unlockGame(id);
    }
  }

  const handlePurchaseAvatar = (id: string, cost: number) => {
    if (coins >= cost && !ownedAvatars.includes(id)) {
      removeCoins(cost); buyAvatar(id);
    }
  }

  const handlePurchaseBackground = (id: string, cost: number) => {
    if (coins >= cost && !ownedBackgrounds.includes(id)) {
      removeCoins(cost); buyBackground(id);
    }
  }

  // 4. Handle Pet Purchase
  const handlePurchasePet = (id: string, cost: number) => {
    // Check if pet is already owned (we only allow one of each pet for now)
    const isOwned = ownedPets.some(p => p.id === id)
    if (coins >= cost && !isOwned) {
      buyPet(id); // usePets hook handles the coin removal and logic
    }
  }

  return (
    <div className="min-h-screen min-w-0 [overflow-wrap:anywhere] relative pb-20">
      
      {/* FIXED HEADER */}
      <div className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b shadow-sm p-4">
        <div className="max-w-3xl mx-auto flex flex-wrap gap-3 items-center justify-between">
          <Button variant="ghost" onClick={onBack} size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back
          </Button>
          
          <div className="flex items-center gap-2 bg-yellow-100 px-4 py-2 rounded-full border border-yellow-300">
            <Trophy className="w-5 h-5 text-yellow-600" />
            <span className="font-bold text-yellow-900">{coins} Available</span>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8">
        <h1 className="text-4xl font-bold mb-8 text-center bg-gradient-to-r from-pink-600 to-purple-600 bg-clip-text text-transparent">
          Item Shop
        </h1>

        {/* SECTION 1: MINIGAMES */}
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-4 border-b border-black/10 pb-2">
            <Gamepad2 className="w-6 h-6 text-purple-600" />
            <h2 className="text-2xl font-bold text-gray-800">Minigames</h2>
          </div>
          <div className="grid gap-6">
            {GAMES.map((game) => {
              const isUnlocked = unlockedGames.includes(game.id)
              return (
                <Card key={game.id} className="p-6 bg-white/90 shadow-lg backdrop-blur">
                  <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex items-center gap-4">
                      <div className="shrink-0 text-4xl">{game.icon}</div>
                      <div className="min-w-0">
                        <h3 className="text-xl font-bold">{game.name}</h3>
                        <p className="text-muted-foreground">{game.description}</p>
                      </div>
                    </div>
                    {isUnlocked ? (
                      <Button onClick={() => { lockGame(game.id); onPlayGame(game.id) }} className="bg-green-600 hover:bg-green-700">
                        Play (1 Use)
                      </Button>
                    ) : (
                      <Button onClick={() => handlePurchaseGame(game.id, game.cost)} disabled={coins < game.cost}>
                        Buy Ticket ({game.cost})
                      </Button>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        </div>

        {/* NEW SECTION 2: PETS & PLANTS */}
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-4 border-b border-black/10 pb-2">
            <Leaf className="w-6 h-6 text-green-600" />
            <h2 className="text-2xl font-bold text-gray-800">Pets & Plants</h2>
          </div>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 gap-4">
            {PETS.map((pet) => {
              const isOwned = ownedPets.some(p => p.id === pet.id)
              return (
                <Card key={pet.id} className={`p-4 flex flex-col items-center text-center bg-white/90 ${isOwned ? 'opacity-75' : ''}`}>
                  <div className="h-16 w-16 mb-4 flex items-center justify-center text-6xl group">
                    <span className={`transition-transform duration-300 ${pet.hoverAnim}`}>
                      {pet.icon}
                    </span>
                  </div>
                  <h3 className="font-bold mb-1">{pet.name}</h3>
                  <p className="text-xs text-slate-500 uppercase font-semibold mb-2">{pet.type}</p>
                  <p className="text-sm text-gray-500 mb-4">Cost: {pet.price} Coins</p>
                  
                  <Button 
                    onClick={() => handlePurchasePet(pet.id, pet.price)} 
                    disabled={isOwned || coins < pet.price}
                    className={`w-full ${isOwned ? 'bg-slate-200 text-slate-500' : 'bg-green-500 hover:bg-green-600'}`}
                  >
                    {isOwned ? "Already Owned" : "Adopt"}
                  </Button>
                </Card>
              )
            })}
          </div>
        </div>

        {/* SECTION 3: AVATARS */}
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-4 border-b border-black/10 pb-2">
            <User className="w-6 h-6 text-blue-600" />
            <h2 className="text-2xl font-bold text-gray-800">Avatars</h2>
          </div>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 gap-4">
            {AVATARS.map((avatar) => {
              const isOwned = ownedAvatars.includes(avatar.id)
              const isActive = currentAvatar === avatar.id
              return (
                <Card key={avatar.id} className={`p-4 flex flex-col items-center text-center bg-white/90 ${isActive ? 'border-4 border-blue-500' : ''}`}>
                  <div className="h-16 w-16 mb-4 relative flex items-center justify-center">
                    {avatar.image ? (
                      <img 
                        src={avatar.image} 
                        alt={avatar.name} 
                        className="w-full h-full object-contain" 
                      />
                    ) : (
                      <div className="text-6xl">{avatar.icon}</div>
                    )}
                  </div>
                  <h3 className="font-bold mb-1">{avatar.name}</h3>
                  <p className="text-sm text-gray-500 mb-4">{avatar.cost === 0 ? "Free" : `Cost: ${avatar.cost}`}</p>
                  {isOwned ? (
                    <Button 
                      variant={isActive ? "secondary" : "default"} 
                      onClick={() => equipAvatar(avatar.id)}
                      disabled={isActive}
                      className="w-full"
                    >
                      {isActive ? <><Check className="w-4 h-4 mr-2"/> Equipped</> : "Equip"}
                    </Button>
                  ) : (
                    <Button 
                      onClick={() => handlePurchaseAvatar(avatar.id, avatar.cost)} 
                      disabled={coins < avatar.cost}
                      className="w-full bg-pink-500 hover:bg-pink-600"
                    >
                      Buy
                    </Button>
                  )}
                </Card>
              )
            })}
          </div>
        </div>

        {/* SECTION 4: BACKGROUNDS */}
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-4 border-b border-black/10 pb-2">
            <Palette className="w-6 h-6 text-orange-600" />
            <h2 className="text-2xl font-bold text-gray-800">Backgrounds</h2>
          </div>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 gap-4">
            {BACKGROUNDS.map((bg) => {
              const isOwned = ownedBackgrounds.includes(bg.id)
              const isActive = activeBackground === bg.id
              return (
                <Card key={bg.id} className={`overflow-hidden bg-white/90 ${isActive ? 'ring-4 ring-orange-500' : ''}`}>
                  <div className={`h-24 w-full ${bg.class}`} />
                  <div className="p-4 text-center">
                    <h3 className="font-bold mb-1">{bg.name}</h3>
                    <p className="text-sm text-gray-500 mb-3">{bg.cost === 0 ? "Free" : `Cost: ${bg.cost}`}</p>
                    {isOwned ? (
                      <Button 
                        variant={isActive ? "secondary" : "default"} 
                        onClick={() => equipBackground(bg.id)}
                        disabled={isActive}
                        className="w-full"
                      >
                        {isActive ? "Active" : "Activate"}
                      </Button>
                    ) : (
                      <Button 
                        onClick={() => handlePurchaseBackground(bg.id, bg.cost)} 
                        disabled={coins < bg.cost}
                        className="w-full bg-orange-500 hover:bg-orange-600"
                      >
                        Buy
                      </Button>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}