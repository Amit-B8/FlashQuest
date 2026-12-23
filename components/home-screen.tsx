"use client"

import { PetCustomization, ACCESSORIES } from "@/components/pet-customization"
import { useStudyProgress } from "@/hooks/use-study-progress"
import { readRecentStudy, type RecentStudy } from "@/lib/recent-study"
import { DailyQuests } from "@/components/daily-quests"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { BookOpen, Trophy, ShoppingBag, Sparkles } from "lucide-react"
import { useCoins } from "@/hooks/use-coins"
import { useSets } from "@/hooks/use-sets"
import { useAvatar } from "@/hooks/use-avatar"
import { usePets } from "@/hooks/use-pets"
import { AVATARS, PETS } from "@/lib/data"
import type { Screen } from "@/app/page"

type HomeScreenProps = {
  onNavigate: (screen: Screen) => void
  onStudyAgain: (recent: RecentStudy) => void
}

export function HomeScreen({ onNavigate, onStudyAgain }: HomeScreenProps) {
  const { coins } = useCoins()
  const { sets } = useSets()
  const totalCards = sets.reduce((total, set) => total + set.cards.length, 0)
  const [recent, setRecent] = useState<RecentStudy | null>(null)
  useEffect(() => { setRecent(readRecentStudy()) }, [])
  const recentSet = sets.find(set => set.id === recent?.setId && set.cards.length > 0)
  const { currentAvatar } = useAvatar()
  const { ownedPets, feedPet, revivePet, isPetAlive, customizePet, error: petError } = usePets()
  const { progress } = useStudyProgress()

  const currentAvatarData = AVATARS.find(a => a.id === currentAvatar) || AVATARS[0]

  // TICKER: Updates every second now (1000ms) for the seconds counter
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 1000); 
    return () => clearInterval(timer);
  }, []);

  // UPDATED HELPER: Now includes Seconds
  const getTimeLeft = (deathTime: number) => {
    const total = deathTime - Date.now()
    if (total <= 0) return "0h 0m 0s"
    
    const hours = Math.floor(total / (1000 * 60 * 60))
    const mins = Math.floor((total / 1000 / 60) % 60)
    const secs = Math.floor((total / 1000) % 60) // Logic for seconds
    
    return `${hours}h ${mins}m ${secs}s`
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 relative z-10 w-full overflow-y-auto overflow-x-hidden">
      
      {/* Top Right Avatar */}
      <div className="flex items-center gap-3 mb-6 md:absolute md:top-6 md:right-6 md:mb-0">
        <div className="w-14 h-14 bg-white/80 backdrop-blur rounded-full border-2 border-white/50 flex items-center justify-center shadow-md overflow-hidden">
           {currentAvatarData.image ? (
              <img src={currentAvatarData.image} alt="Avatar" className="w-full h-full object-cover" />
           ) : (
              <span className="text-3xl">{currentAvatarData.icon}</span>
           )}
        </div>
      </div>

      <div className="text-center mb-12 space-y-4">
        <div className="flex items-center justify-center gap-3 mb-6">
          <Sparkles className="w-10 h-10 md:w-12 md:h-12 text-yellow-500 animate-pulse" />
          <h1 className="text-5xl md:text-6xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent drop-shadow-sm">
            FlashQuest
          </h1>
          <Sparkles className="w-10 h-10 md:w-12 md:h-12 text-yellow-500 animate-pulse" />
        </div>
        
        <p className="text-lg text-slate-700 font-medium max-w-md mx-auto">
          Create flashcards, test your knowledge, earn coins, and unlock epic minigames
        </p>
      </div>

      {/* Coins Card */}
      <Card className="p-6 mb-8 bg-gradient-to-r from-yellow-100 to-amber-100 border-yellow-300 shadow-lg">
        <div className="flex items-center gap-3">
          <Trophy className="w-8 h-8 text-yellow-600" />
          <div>
            <p className="text-sm text-yellow-800 font-medium">Your Coins</p>
            <p className="text-3xl font-bold text-yellow-900">{coins}</p>
          </div>
        </div>
      </Card>

      {/* Buttons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl w-full mb-12">
        <Button
          size="lg"
          className="h-32 flex flex-col gap-3 bg-blue-600 hover:bg-blue-700 text-white shadow-xl border-b-4 border-blue-800"
          onClick={() => onNavigate("create")}
        >
          <BookOpen className="w-10 h-10" />
          <div className="text-center">
            <p className="font-bold text-lg">Create Set</p>
            <p className="text-sm text-blue-100">{sets.length} {sets.length === 1 ? "set" : "sets"} &middot; {totalCards} {totalCards === 1 ? "card" : "cards"}</p>
          </div>
        </Button>

        <Button
          size="lg"
          className="h-32 flex flex-col gap-3 bg-purple-600 hover:bg-purple-700 text-white shadow-xl border-b-4 border-purple-800"
          onClick={() => onNavigate("test")}
          disabled={sets.length === 0}
        >
          <Trophy className="w-10 h-10" />
          <div className="text-center">
            <p className="font-bold text-lg">Test Yourself</p>
            <p className="text-sm text-purple-100">Earn coins here</p>
          </div>
        </Button>

        <Button
          size="lg"
          className="h-32 flex flex-col gap-3 bg-pink-600 hover:bg-pink-700 text-white shadow-xl border-b-4 border-pink-800"
          onClick={() => onNavigate("shop")}
        >
          <ShoppingBag className="w-10 h-10" />
          <div className="text-center">
            <p className="font-bold text-lg">Shop</p>
            <p className="text-sm text-pink-100">Unlock Avatars & Pets</p>
          </div>
        </Button>
      </div>

      <div className="w-full flex flex-wrap justify-center gap-3 mb-6">
        <Button variant="outline" className="bg-white" onClick={() => onNavigate("progress")}>Stats, achievements & backups</Button>
      </div>
      {recent && recentSet && (
        <Card className="w-full mb-6 p-5 bg-white border-purple-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-purple-700">Jump back into studying</h2>
              <p className="font-semibold text-slate-800 break-words">{recentSet.name}</p>
              <p className="text-sm text-slate-500">{recentSet.cards.length} cards ? {recent.mode === "flip" ? "Flashcards" : "Type Test"} ? Start a fresh round</p>
            </div>
            <Button onClick={() => onStudyAgain(recent)}>Study again</Button>
          </div>
        </Card>
      )}
      <DailyQuests />
      <p className="text-sm text-slate-600 bg-white/90 rounded-lg px-4 py-2 mb-6">Saved on this device ? Back up your progress before clearing browser data.</p>

      {petError && <p role="alert" className="bg-white text-red-700 p-3">{petError}</p>}
      {/* --- PETS & PLANTS SECTION --- */}
      {ownedPets.length > 0 && (
        <div className="w-full max-w-2xl pt-8 border-t border-slate-200/50 mb-12">
          <h2 className="mx-auto w-fit rounded-full bg-white px-4 py-2 text-center text-slate-700 font-bold uppercase tracking-widest text-sm mb-8">
            Your Companions
          </h2>
          
          <div className="flex flex-wrap justify-center gap-6">
            {ownedPets.map((status) => {
              const data = PETS.find(p => p.id === status.id);
              if (!data) return null;
              
              const alive = isPetAlive(status.deathTime);

              return (
                <div key={status.id} className="flex min-w-0 w-full max-w-xs flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm [overflow-wrap:anywhere] [&_button]:min-h-10">
                  
                  {/* ICON CONTAINER: 
                      We put the 'group' class here on the box. 
                      The animation happens on the SPAN inside.
                      This prevents the 'spazzing' bug. 
                  */}
                  <div className={"relative h-24 w-24 rounded-full flex items-center justify-center group " + (progress.correct >= 100 ? "bg-amber-100 ring-2 ring-amber-300" : progress.correct >= 25 ? "bg-purple-100 ring-2 ring-purple-200" : "")}>
                    <span className={`text-6xl transition-all duration-300 ${alive ? data.hoverAnim : "opacity-40 grayscale"}`}>
                      {alive ? data.icon : "👻"}
                    </span>
                  </div>

                  <span className="text-xl" aria-label={status.accessory || "No accessory"}>{ACCESSORIES.find(a => a.id === status.accessory)?.icon}</span>
                  <p className="text-xs font-semibold text-purple-700 mt-2">{progress.correct >= 100 ? "Legendary companion" : progress.correct >= 25 ? "Study buddy" : "New friend"}</p>
                  <p className="text-sm text-slate-600 text-center">{progress.correct >= 100 ? "Fully evolved!" : Math.max(0, (progress.correct >= 25 ? 100 : 25) - progress.correct) + " correct cards to evolve"}</p>
                  {/* Name, Timer & Interaction */}
                  <div className="min-w-0 max-w-full text-center mt-1 flex flex-col items-center">
                    <p className="text-sm font-bold text-slate-600">{status.name || data.name}</p>
                    
                    {/* Timer Logic */}
                    <p className={`text-sm font-mono font-bold mt-1 ${alive ? "text-green-800" : "text-red-700"}`}>
                      {alive ? getTimeLeft(status.deathTime) : "Needs Revive"}
                    </p>

                    {alive ? (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-auto min-h-10 max-w-full whitespace-normal px-3 py-2 mt-2 text-sm font-bold bg-yellow-50 hover:bg-yellow-100 border-yellow-300 text-yellow-900 hover:text-yellow-950 rounded-full shadow-sm"
                        onClick={() => feedPet(status.id)}
                      >
                        FEED (10¢) TO ADD 30 MINS
                      </Button>
                    ) : (
                      <Button 
                        variant="default" 
                        size="sm" 
                        className="h-auto min-h-10 max-w-full whitespace-normal px-3 py-2 mt-2 text-sm font-bold bg-purple-600 hover:bg-purple-700 text-white rounded-full shadow-md"
                        onClick={() => revivePet(status.id)}
                      >
                        REVIVE ({Math.floor(data.price / 2)}¢)
                      </Button>
                    )}
                    <PetCustomization pet={status} xp={progress.xp} onSave={customizePet} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  )
}