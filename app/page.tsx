"use client"

import type { RecentStudy } from "@/lib/recent-study"
import { useCallback, useEffect, useRef, useState } from "react"
import { MemoryGame } from "@/components/memory-game"
import { WantedGame } from "@/components/wanted-game"
import { ProgressScreen } from "@/components/progress-screen"
import { HomeScreen } from "@/components/home-screen"
import { CreateSet } from "@/components/create-set"
import { QuizMode } from "@/components/quiz-mode"
import { Shop } from "@/components/shop"
import { BACKGROUNDS } from "@/lib/data"
import { useBackground } from "@/hooks/use-background"

export type Screen = "home" | "create" | "test" | "shop" | "memory-game" | "wanted-game" | "progress"

const SCREENS: Screen[] = ["home", "create", "test", "shop", "memory-game", "wanted-game", "progress"]
function historyScreen(): Screen {
  const screen = window.history.state?.flashquestScreen
  return SCREENS.includes(screen) ? screen : "home"
}

export default function Page() {
  const [currentScreen, setCurrentScreen] = useState<Screen>("home")
  const [studyRequest, setStudyRequest] = useState<RecentStudy | null>(null)
  const unsaved = useRef(false)
  const historyIndex = useRef(0)
  const restoringHistory = useRef(false)
  const onDirtyChange = useCallback((dirty: boolean) => { unsaved.current = dirty }, [])
  const canLeave = () => !unsaved.current || window.confirm("Discard your unsaved edits?")
  const { activeBackground } = useBackground()

  useEffect(() => {
    // Keep Next.js history fields intact while adding our screen navigation.
    const screen = historyScreen()
    historyIndex.current = window.history.state?.flashquestIndex ?? 0
    window.history.replaceState({ ...window.history.state, flashquestScreen: screen, flashquestIndex: historyIndex.current }, "")
    setCurrentScreen(screen)
    const onPopState = () => {
      if (restoringHistory.current) { restoringHistory.current = false; return }
      const targetIndex = window.history.state?.flashquestIndex ?? historyIndex.current - 1
      if (!canLeave()) {
        restoringHistory.current = true
        window.history.go(historyIndex.current - targetIndex)
        return
      }
      historyIndex.current = targetIndex
      unsaved.current = false
      setStudyRequest(null)
      setCurrentScreen(historyScreen())
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current) { event.preventDefault(); event.returnValue = "" }
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    window.addEventListener("popstate", onPopState)
    return () => {
      window.removeEventListener("popstate", onPopState)
      window.removeEventListener("beforeunload", onBeforeUnload)
    }
  }, [])

  const navigateTo = (screen: Screen) => {
    if (screen === currentScreen || restoringHistory.current || !canLeave()) return
    unsaved.current = false
    historyIndex.current++
    if (screen !== "test") setStudyRequest(null)
    window.history.pushState({
      ...window.history.state,
      flashquestScreen: screen,
      flashquestIndex: historyIndex.current,
      flashquestParent: currentScreen,
    }, "")
    setCurrentScreen(screen)
  }

  const goBackTo = (screen: Screen) => {
    if (restoringHistory.current) return
    if (window.history.state?.flashquestParent === screen) {
      window.history.back()
    } else {
      navigateTo(screen)
    }
  }

  const handlePlayGame = (gameId: string) => {
    if (gameId === "memory-game") {
        navigateTo("memory-game")
    } else if (gameId === "wanted-game") {
        navigateTo("wanted-game")
    }
  }

  const renderBackground = () => {
    const bgItem = BACKGROUNDS.find(b => b.id === activeBackground)
    const bgClass = bgItem ? bgItem.class : "bg-gradient-to-br from-blue-50 to-purple-50"
    return <div className={`fixed inset-0 ${bgClass} -z-50 transition-colors duration-500`} />
  }

  return (
    // 1. CHANGED: Added flex-col so footer pushes to bottom naturally
    <main className="min-h-screen flex flex-col relative overflow-hidden">
      {renderBackground()}

      {/* 2. WRAPPER: flex-1 ensures this takes up all available space, pushing footer down */}
      <div className="flex-1 w-full max-w-4xl mx-auto flex flex-col">
        {currentScreen === "progress" && <ProgressScreen onBack={() => goBackTo("home")} />}
        {currentScreen === "home" && <HomeScreen onNavigate={navigateTo} onStudyAgain={recent => { setStudyRequest(recent); navigateTo("test") }} />}
        {currentScreen === "create" && <CreateSet onDirtyChange={onDirtyChange} onBack={() => goBackTo("home")} />}
        {currentScreen === "test" && <QuizMode studyRequest={studyRequest} onStudyStarted={() => setStudyRequest(null)} onBack={() => goBackTo("home")} />}
        {currentScreen === "shop" && <Shop onBack={() => goBackTo("home")} onPlayGame={handlePlayGame} />}
        {currentScreen === "memory-game" && <MemoryGame onBack={() => goBackTo("shop")} />}
        {currentScreen === "wanted-game" && <WantedGame onBack={() => goBackTo("shop")} />}
      </div>

      {/* 3. REAL FOOTER: Sits below content, center aligned, darker text */}
      <footer className="py-6 text-center z-10">
         <p className="font-medium text-sm text-black/60">
            Built with Next.js and Tailwind CSS. © 2025 Amit Boodhoo.
         </p>
      </footer>

    </main>
  )
}