"use client"

import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { 
  ArrowLeft, Check, X, Trophy, Trash2, Pencil, Plus, 
  ChevronDown, ChevronUp, RotateCw, Keyboard, AlertCircle, Upload, 
  Mic, MicOff, Star 
} from "lucide-react"
import { IMAGE_ACCEPT } from "@/lib/image-validation"
import { useImageUpload } from "@/hooks/use-image-upload"
import { cardSchema, validationMessage } from "@/lib/validation"
import { useSets, FlashcardSet, Flashcard } from "@/hooks/use-sets"
import { rememberStudy, type RecentStudy } from "@/lib/recent-study"
import { useStudyProgress } from "@/hooks/use-study-progress"
import { useCoins } from "@/hooks/use-coins"

type QuizModeProps = {
  onBack: () => void
  studyRequest?: RecentStudy | null
  onStudyStarted?: () => void
}

export function QuizMode({ onBack, studyRequest, onStudyStarted }: QuizModeProps) {
  // 1. HOOKS
  const { sets, error: setsError, toggleFavorite, removeSet, renameSet, addCardToSet, updateCard, deleteCard } = useSets()
  const { coins, addCoins } = useCoins()
  const study = useStudyProgress()
  const resolved = useRef(new Map<number, boolean>())
  const retried = useRef(new Set<number>())
  const advanced = useRef(new Set<number>())
  useEffect(() => () => stopListening(false), [])

  // 2. DASHBOARD STATE
  const [expandedSetId, setExpandedSetId] = useState<string | null>(null)

  const [favoriteError, setFavoriteError] = useState("")
  const [setSearch, setSetSearch] = useState("")
  const filteredSets = sets.filter(set =>
    set.name.toLowerCase().includes(setSearch.trim().toLowerCase())
  ).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite))

  // 3. GAME STATE
  const [isReviewRound, setIsReviewRound] = useState(false)
  const [activeSet, setActiveSet] = useState<FlashcardSet | null>(null)
  const [gameMode, setGameMode] = useState<"dashboard" | "flip" | "type">("dashboard")
  
  // Randomization & Stats
  const [shuffledCards, setShuffledCards] = useState<Flashcard[]>([])
  const [missedQuestions, setMissedQuestions] = useState<Flashcard[]>([])

  // Flashcard Logic State
  const [currentIndex, setCurrentIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  
  // VOICE STATE (New)
  const [isListening, setIsListening] = useState(false)
  const [spokenText, setSpokenText] = useState("")
  const [speechError, setSpeechError] = useState("")
  const recognitionRef = useRef<any>(null)

  // Type Logic State
  const [inputAnswer, setInputAnswer] = useState("")
  const [feedback, setFeedback] = useState<"idle" | "correct" | "wrong" | "skipped">("idle")
  
  // Shared Stats
  const [score, setScore] = useState(0)
  const [isFinished, setIsFinished] = useState(false)

  // --- MODAL & FORM STATE (For Images) ---
  const modalTrigger = useRef<HTMLElement | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingCardIndex, setEditingCardIndex] = useState<number | null>(null)
  const [editingSetId, setEditingSetId] = useState<string | null>(null)
  
  const [formQuestion, setFormQuestion] = useState("")
  const [formAnswer, setFormAnswer] = useState("")
  const [formImage, setFormImage] = useState<string | undefined>(undefined)
  const modalUpload = useImageUpload(setFormImage)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const modalOriginal = useRef("")
  const modalDirty = modalUpload.busy || JSON.stringify([formQuestion, formAnswer, formImage]) !== modalOriginal.current
  const closeModal = () => {
    if (!modalDirty || confirm("Discard the unsaved changes to this card?")) {
      modalUpload.cancel()
      setIsModalOpen(false)
    }
  }

  // --- HANDLERS: IMAGE UPLOAD ---
  const handleImageUpload = modalUpload.select

  // --- HANDLERS: MODAL OPEN/CLOSE ---
  const openAddModal = (e: React.MouseEvent, setId: string) => {
    modalTrigger.current = e.currentTarget as HTMLElement
    e.stopPropagation()
    modalOriginal.current = JSON.stringify(["", "", undefined])
    modalUpload.cancel()
    setEditingSetId(setId)
    setEditingCardIndex(null) // Adding new
    setFormQuestion("")
    setFormAnswer("")
    setFormImage(undefined)
    setIsModalOpen(true)
  }

  const openEditModal = (e: React.MouseEvent, setId: string, index: number, card: Flashcard) => {
    modalTrigger.current = e.currentTarget as HTMLElement
    e.stopPropagation()
    modalOriginal.current = JSON.stringify([card.question, card.answer, card.image])
    modalUpload.cancel()
    setEditingSetId(setId)
    setEditingCardIndex(index)
    setFormQuestion(card.question)
    setFormAnswer(card.answer)
    setFormImage(card.image)
    setIsModalOpen(true)
  }

  const handleSaveCard = () => {
    if (!editingSetId || modalUpload.busy) return
    try {
      const newCard = cardSchema.parse({ question: formQuestion.trim(), answer: formAnswer.trim(), image: formImage })
      if (editingCardIndex !== null) updateCard(editingSetId, editingCardIndex, newCard)
      else addCardToSet(editingSetId, newCard)
      setIsModalOpen(false)
    } catch (error) { alert(validationMessage(error)) }
  }


  // --- MANAGEMENT HANDLERS ---
  const handleEditSet = (e: React.MouseEvent, id: string, currentName: string) => {
    e.stopPropagation()
    const newName = prompt("Enter a new name for this set:", currentName)
    if (newName !== null) {
      try { renameSet(id, newName.trim()) } catch (error) { alert(validationMessage(error)) }
    }
  }

  const handleDeleteCard = (setId: string, index: number) => {
    if (confirm("Delete this card permanently?")) {
      try { deleteCard(setId, index) } catch (error) { alert(validationMessage(error)) }
    }
  }

  const toggleExpand = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setExpandedSetId(expandedSetId === id ? null : id)
  }
  
  // Detach callbacks before aborting so an old session cannot affect a new card.
  function stopListening(updateUI = true) {
    const recognition = recognitionRef.current
    recognitionRef.current = null
    if (recognition) {
      recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null
      recognition.abort()
    }
    if (updateUI) {
      setIsListening(false)
      setSpeechError("")
    }
  }

  const toggleListening = () => {
    if (recognitionRef.current) {
      stopListening()
      return
    }
    setSpeechError("")
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) {
      setSpeechError("Voice input isn't supported in this browser. Try Chrome, or use Show Answer to keep studying.")
      return
    }

    try {
      const recognition = new SpeechRecognition()
      recognition.lang = "en-US"
      recognition.continuous = false
      recognition.interimResults = true
      recognitionRef.current = recognition
      setIsListening(true)
      setSpokenText("")

      recognition.onresult = (event: any) => {
        if (recognitionRef.current !== recognition) return
        setSpokenText(event.results[0][0].transcript)
      }
      recognition.onerror = (event: { error: string }) => {
        if (recognitionRef.current !== recognition) return
        const messages: Record<string, string> = {
          network: "Voice recognition couldn't connect to its speech service. Check your internet connection and try Say Answer again, or use Show Answer to keep studying.",
          "not-allowed": "Microphone access was blocked. Allow microphone access in your browser's site settings, then try again.",
          "service-not-allowed": "Your browser's speech service is unavailable. Try Chrome, or use Show Answer to keep studying.",
          "audio-capture": "No working microphone was found. Check your microphone connection and browser settings.",
          "no-speech": "No speech was detected. Try Say Answer again and speak clearly.",
        }
        stopListening()
        if (event.error !== "aborted") {
          setSpeechError(messages[event.error] || "Voice input couldn't start. Try again, or use Show Answer to keep studying.")
        }
      }
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return
        recognitionRef.current = null
        setIsListening(false)
      }
      recognition.start()
    } catch {
      stopListening()
      setSpeechError("Voice input couldn't start. Check microphone permissions and try again, or use Show Answer to keep studying.")
    }
  }

  // --- GAME LOGIC ---

  const startGame = (set: FlashcardSet, mode: "flip" | "type", review = false) => {
    if (!set.cards.length) return
    setIsReviewRound(review)
    rememberStudy({ setId: set.id, mode })
    stopListening()
    resolved.current.clear()
    retried.current.clear()
    advanced.current.clear()
    setActiveSet(set)
    setGameMode(mode)
    
    // Randomize
    const shuffled = [...set.cards]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    setShuffledCards(shuffled)
    
    // Reset stats
    setMissedQuestions([])
    setCurrentIndex(0)
    setScore(0)
    setIsFinished(false)
    
    // Reset inputs
    setShowAnswer(false)
    setInputAnswer("")
    setFeedback("idle")
    setSpokenText("") // Reset voice
    setIsListening(false)
  }

  const startedRequest = useRef<RecentStudy | null>(null)
  useEffect(() => {
    if (!studyRequest || startedRequest.current === studyRequest || !sets.length) return
    startedRequest.current = studyRequest
    const set = sets.find(set => set.id === studyRequest.setId)
    if (set?.cards.length) startGame(set, studyRequest.mode)
    onStudyStarted?.()
  }, [studyRequest, sets, onStudyStarted])

  const nextCard = () => {
    if (advanced.current.has(currentIndex)) return
    advanced.current.add(currentIndex)
    stopListening()
    setShowAnswer(false)
    setInputAnswer("")
    setFeedback("idle")
    setSpokenText("") // Reset voice
    setIsListening(false)

    if (currentIndex < shuffledCards.length - 1) {
      setCurrentIndex(prev => prev + 1)
    } else {
      if (activeSet) study.finish(activeSet.id, [...resolved.current.values()].filter(Boolean).length, shuffledCards.length, isReviewRound)
      setIsFinished(true)
    }
  }

  // --- ACTION HANDLERS ---

  // 1. Flip Mode
  const resolveCard = (correct: boolean) => {
    if (resolved.current.has(currentIndex)) return false
    const firstTry = correct && !retried.current.has(currentIndex)
    resolved.current.set(currentIndex, firstTry)
    study.answer(firstTry)
    if (firstTry) setScore(s => s + 1)
    else setMissedQuestions(prev => [...prev, shuffledCards[currentIndex]])
    return true
  }
  const handleFlipCorrect = () => { if (resolveCard(true)) { addCoins(1); nextCard() } }
  const handleFlipWrong = () => { if (resolveCard(false)) nextCard() }

  // 2. Type Mode
  const handleTypeSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (resolved.current.has(currentIndex) || !inputAnswer.trim()) return
    const cleanInput = inputAnswer.trim().toLowerCase()
    const cleanAnswer = shuffledCards[currentIndex].answer.trim().toLowerCase()

    if (cleanInput === cleanAnswer) {
      setFeedback("correct")
      resolveCard(true)
      addCoins(2) 
      // Waits for user to click "Next"
    } else {
      retried.current.add(currentIndex)
      setFeedback("wrong")
    }
  }

  const handleTypeSkip = () => {
    if (!resolveCard(false)) return
    setFeedback("skipped")
    // Waits for user to click "Next"
  }

  // --- VIEW 1: DASHBOARD ---
  if (gameMode === "dashboard") {
    return (
      <div className="min-h-screen min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 relative z-10">
        
        {/* --- MODAL OVERLAY --- */}
        <Dialog open={isModalOpen} onOpenChange={(open) => { if (!open) closeModal() }}>
          <DialogContent className="min-w-0 sm:max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6 bg-white [overflow-wrap:anywhere]"
            onPointerDownOutside={(event) => { event.preventDefault(); event.detail.originalEvent.preventDefault(); closeModal() }}
            onCloseAutoFocus={(event) => { event.preventDefault(); modalTrigger.current?.focus() }}>
            <DialogDescription className="sr-only">Edit the question, optional image, and answer, then save your card.</DialogDescription>
              <DialogTitle className="text-xl font-bold pr-6">{editingCardIndex !== null ? "Edit Card" : "Add New Card"}</DialogTitle>
              
              <div className="space-y-4">
                <div>
                  <label htmlFor="quiz-modal-question" className="text-sm font-medium text-slate-500 mb-1 block">Question</label>
                  <Input 
                    id="quiz-modal-question" value={formQuestion}
                    onChange={(e) => setFormQuestion(e.target.value)} 
                    placeholder="e.g. What is the powerhouse of the cell?"
                  />
                </div>

                {/* IMAGE UPLOADER */}
                <div>
                  <label htmlFor="quiz-modal-image" className="text-sm font-medium text-slate-500 mb-1 block">Image (Optional)</label>
                <p className="mb-2 text-xs text-slate-600">PNG, JPEG, WebP or GIF; up to 500 KB and 2048 x 2048 pixels.</p>
                  <div className="flex flex-wrap items-center gap-4">
                    <Button 
                      type="button" variant="outline" size="sm" 
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-slate-50 border-dashed border-2 text-slate-500"
                    >
                      <Upload className="w-4 h-4 mr-2" /> {formImage ? "Change Image" : "Upload Image"}
                    </Button>
                    
                    {/* Hidden Input */}
                    <input 
                      id="quiz-modal-image" type="file" ref={fileInputRef} className="hidden"
                      accept={IMAGE_ACCEPT} onChange={handleImageUpload}
                    />

                    {/* Preview */}
                    {formImage && (
                        <div className="relative w-12 h-12 rounded border overflow-hidden group">
                          <img src={formImage} alt="Preview" className="w-full h-full object-cover" />
                          <button type="button" aria-label="Remove image"
                             onClick={() => { modalUpload.cancel(); setFormImage(undefined) }}
                             className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 transition-opacity"
                          >
                             <X className="w-4 h-4 text-white" />
                          </button>
                        </div>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="quiz-modal-answer" className="text-sm font-medium text-slate-500 mb-1 block">Answer</label>
                  <Input 
                    id="quiz-modal-answer" value={formAnswer}
                    onChange={(e) => setFormAnswer(e.target.value)} 
                    placeholder="e.g. Mitochondria"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 mt-6">
                <Button variant="ghost" onClick={closeModal}>Cancel</Button>
                <Button onClick={handleSaveCard} disabled={modalUpload.busy || !formQuestion || !formAnswer}>{modalUpload.busy ? "Checking image..." : "Save Card"}</Button>
              </div>
            </DialogContent>
      </Dialog>

        <div className="max-w-3xl mx-auto">
          <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-sm mb-8 border border-white/50">
            <Button variant="ghost" onClick={onBack} className="mb-2 pl-0 hover:bg-transparent">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Home
            </Button>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
              Study Dashboard
            </h1>
          </div>

          {sets.length > 0 && (
            <div className="mb-6 rounded-xl bg-white/95 p-4 shadow-sm">
              <label htmlFor="set-search" className="mb-2 block text-sm font-semibold text-slate-700">Search your sets</label>
              <div className="flex gap-2">
                <Input id="set-search" type="search" placeholder="Search by set name..." value={setSearch}
                  onChange={e => setSetSearch(e.target.value)} className="min-w-0" />
                {setSearch && <Button variant="outline" onClick={() => setSetSearch("")}>Clear</Button>}
              </div>
              <p role="status" className="mt-2 text-sm text-slate-500">{filteredSets.length} of {sets.length} sets</p>
            </div>
          )}

          {setsError && <p role="alert" className="mb-4 rounded bg-white p-3 text-red-700">{setsError}</p>}
          {favoriteError && <p role="alert" className="mb-4 rounded-lg bg-white p-3 text-red-700">{favoriteError}</p>}
          <div className="grid gap-4">
            {sets.length === 0 ? (
              <div className="text-center p-8 bg-white/80 rounded-xl border-2 border-dashed border-gray-300">
                <p className="text-gray-500 mb-4">No flashcards found!</p>
                <Button onClick={onBack} variant="outline">Go Create One</Button>
              </div>
            ) : filteredSets.length === 0 ? (
              <div className="rounded-xl bg-white/90 p-8 text-center">
                <p className="text-slate-600">No sets match your search. Try another name or clear the search.</p>
              </div>
            ) : (
              filteredSets.map((set) => {
                const isOpen = expandedSetId === set.id
                
                return (
                  <div key={set.id} className="relative group">
                    <Card className={`min-w-0 p-4 sm:p-6 bg-white/95 backdrop-blur shadow-md transition-all border-l-4 border-l-purple-500 ${isOpen ? 'ring-2 ring-purple-400' : ''}`}>
                      <div className="flex flex-col md:flex-row justify-between md:items-start gap-4">
                          
                          {/* LEFT: Info & Play */}
                          <div className="min-w-0 flex-1">
                             <h3 className="text-xl font-bold text-slate-800">{set.name}</h3>
                             <p className="text-sm text-slate-500 mb-4">{set.cards.length} cards</p>
                             
                             <div className="flex flex-wrap gap-3">
                                 <Button 
                                   onClick={() => startGame(set, "flip")}
                                   disabled={set.cards.length === 0}
                                   className="bg-blue-100 text-blue-700 hover:bg-blue-200 border border-blue-200"
                                 >
                                     <RotateCw className="w-4 h-4 mr-2" /> Flashcards
                                 </Button>
                                 <Button 
                                   onClick={() => startGame(set, "type")}
                                   disabled={set.cards.length === 0}
                                   className="bg-purple-100 text-purple-700 hover:bg-purple-200 border border-purple-200"
                                 >
                                     <Keyboard className="w-4 h-4 mr-2" /> Type Test
                                 </Button>
                             </div>
                          </div>

                          {/* RIGHT: Management */}
                          <div className="flex flex-wrap gap-1 self-start">
                             <Button variant="ghost" size="icon"
                               aria-label={set.favorite ? "Unfavorite " + set.name : "Favorite " + set.name}
                               aria-pressed={!!set.favorite}
                               title={set.favorite ? "Remove from favorites" : "Favorite this set"}
                               onClick={() => {
                                 try { toggleFavorite(set.id); setFavoriteError("") }
                                 catch { setFavoriteError("Could not save your favorite. Your browser storage may be full.") }
                               }}>
                               <Star className={set.favorite ? "w-5 h-5 fill-amber-400 text-amber-500" : "w-5 h-5 text-slate-400"} />
                             </Button>
                             <Button variant="ghost" size="icon" onClick={(e) => openAddModal(e, set.id)} aria-label={"Add card to " + set.name} title="Add Card">
                                 <Plus className="w-5 h-5 text-gray-400 hover:text-green-600" />
                             </Button>
                             <Button variant="ghost" size="icon" onClick={(e) => handleEditSet(e, set.id, set.name)} aria-label={"Rename " + set.name} title="Rename">
                                 <Pencil className="w-5 h-5 text-gray-400 hover:text-blue-600" />
                             </Button>
                             <Button variant="ghost" size="icon" onClick={(e) => {
                                 e.stopPropagation();
                                 if(confirm("Delete set?")) removeSet(set.id);
                             }} aria-label={"Delete set " + set.name} title="Delete Set">
                                 <Trash2 className="w-5 h-5 text-gray-400 hover:text-red-600" />
                             </Button>
                             <Button variant="ghost" size="icon" aria-expanded={isOpen} aria-label={(isOpen ? "Collapse " : "Expand ") + set.name} onClick={(e) => toggleExpand(e, set.id)}>
                                 {isOpen ? <ChevronUp className="w-5 h-5 text-gray-600" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
                             </Button>
                          </div>
                      </div>
                    </Card>

                    {/* EXPANDED LIST */}
                    {isOpen && (
                      <div className="mt-2 ml-4 p-4 bg-white/80 rounded-lg border border-white shadow-inner animate-in slide-in-from-top-2">
                        <h4 className="text-xs font-bold text-slate-400 uppercase mb-2">Manage Cards</h4>
                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                          {set.cards.map((card, index) => (
                            <div key={index} className="flex items-center justify-between p-2 bg-white border rounded shadow-sm">
                              <div className="min-w-0 flex items-start gap-3">
                                {card.image && (
                                   <div className="w-10 h-10 rounded bg-slate-100 flex-shrink-0 border">
                                      <img src={card.image} alt="thumb" className="w-full h-full object-cover rounded" />
                                   </div>
                                )}
                                <div className="min-w-0 text-sm mr-2">
                                  <span className="font-bold text-blue-600">Q:</span> {card.question} <br/>
                                  <span className="font-bold text-green-600">A:</span> {card.answer}
                                </div>
                              </div>
                              <div className="flex gap-1 flex-shrink-0">
                                <Button size="icon" variant="ghost" className="h-6 w-6" 
                                  aria-label={"Edit card " + (index + 1) + " in " + set.name} onClick={(e) => openEditModal(e, set.id, index, card)}>
                                  <Pencil className="w-3 h-3 text-slate-400 hover:text-blue-600" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-6 w-6" 
                                  aria-label={"Delete card " + (index + 1) + " in " + set.name} onClick={() => handleDeleteCard(set.id, index)}>
                                  <Trash2 className="w-3 h-3 text-slate-400 hover:text-red-600" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    )
  }

  // --- VIEW 2: GAME OVER ---
  if (isFinished && activeSet) {
    const percentage = Math.round((score / shuffledCards.length) * 100)
    
    return (
      <div className="min-h-screen min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 flex flex-col items-center justify-center">
        <div className="max-w-md w-full space-y-4">
          
          {study.error && <p role="alert" className="bg-white p-3 text-red-700">{study.error}</p>}
          {/* Main Result Card */}
          <Card className="min-w-0 p-4 sm:p-8 bg-white/95 backdrop-blur shadow-xl text-center border-t-4 border-t-purple-500">
            <h2 className="text-3xl font-bold mb-4">{isReviewRound ? "Review Complete!" : "Set Complete!"}</h2>
            {isReviewRound && <p className="mb-3 text-sm text-slate-600">Review practice earns XP without changing your full-set personal best.</p>}
            <div className="text-6xl font-black text-purple-600 mb-2">{percentage}%</div>
            <p className="text-muted-foreground mb-6">You got {score} out of {shuffledCards.length} correct on the first try.</p>
            
            <div className="flex flex-wrap gap-2 justify-center">
              <Button variant="outline" onClick={() => { stopListening(); setGameMode("dashboard") }}>Back to Dashboard</Button>
              <Button onClick={() => startGame(activeSet, gameMode === "flip" ? "flip" : "type", isReviewRound)}>Play Again</Button>
              {missedQuestions.length > 0 && <Button variant="outline" onClick={() => startGame({ ...activeSet, cards: missedQuestions }, gameMode === "flip" ? "flip" : "type", true)}>Practice missed cards</Button>}
            </div>
          </Card>

          {/* Missed Questions Review */}
          {missedQuestions.length > 0 && (
            <Card className="p-6 bg-red-50 border border-red-100 shadow-inner">
               <div className="flex items-center gap-2 mb-4 text-red-700">
                 <AlertCircle className="w-5 h-5" />
                 <h3 className="font-bold text-lg">Missed Questions</h3>
               </div>
               
               <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
                 {missedQuestions.map((card, idx) => (
                   <div key={idx} className="bg-white p-3 rounded border border-red-100 text-left flex gap-3">
                     {card.image && (
                         <div className="w-12 h-12 rounded bg-slate-100 flex-shrink-0 border">
                             <img src={card.image} alt="Review" className="w-full h-full object-cover rounded" />
                         </div>
                     )}
                     <div className="min-w-0 flex-1">
                         <p className="text-sm font-bold text-slate-700 mb-1">Q: {card.question}</p>
                         <p className="text-sm font-medium text-green-600">A: {card.answer}</p>
                     </div>
                   </div>
                 ))}
               </div>
            </Card>
          )}

        </div>
      </div>
    )
  }

  // --- VIEW 3: ACTIVE GAME ---
  if (activeSet && shuffledCards.length > 0) {
    const currentCard = shuffledCards[currentIndex]
    
    return (
      <div className="min-h-screen min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 relative z-10">
        <div className="max-w-2xl mx-auto">
          
          {/* HEADER */}
          <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-sm mb-6 border border-white/50">
            <Button variant="ghost" onClick={() => { stopListening(); setGameMode("dashboard") }} className="mb-2 pl-0 hover:bg-transparent">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Exit to Dashboard
            </Button>
            <div className="flex flex-wrap gap-3 justify-between items-end">
              <div>
                <p className="text-sm text-slate-500 font-medium">Question {currentIndex + 1} of {shuffledCards.length}</p>
                <p className="text-2xl font-bold text-slate-800">Score: {score}</p>
              </div>
              <div className="bg-yellow-100 px-3 py-1 rounded-full border border-yellow-300 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-yellow-600" />
                <span className="font-bold text-yellow-900 text-sm">{coins} coins</span>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label="Question progress"
              aria-valuemin={0}
              aria-valuemax={shuffledCards.length}
              aria-valuenow={currentIndex + 1}
              aria-valuetext={`Question ${currentIndex + 1} of ${shuffledCards.length}`}
              className="mt-4 h-2 w-full overflow-hidden rounded-full bg-purple-100"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-600 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${((currentIndex + 1) / shuffledCards.length) * 100}%` }}
              />
            </div>
          </div>

          {study.error && <p role="alert" className="bg-white p-3 text-red-700">{study.error}</p>}
          {/* MAIN CARD */}
          <Card className="min-w-0 p-4 sm:p-8 bg-white/95 backdrop-blur shadow-xl mb-6 min-h-[300px] flex flex-col justify-center border-t-4 border-t-blue-500">
            
            {/* --- IMAGE DISPLAY AREA (Only shows if image exists) --- */}
            {currentCard.image && (
                <div className="mb-6 rounded-lg overflow-hidden border border-slate-200 max-h-64 flex justify-center bg-slate-50">
                    <img src={currentCard.image} alt="Card visual" className="max-w-full max-h-64 object-contain" />
                </div>
            )}

            {/* --- FLASHCARD MODE --- */}
            {gameMode === "flip" && (
                <>
                    <div className="flex flex-wrap gap-3 justify-between items-center mb-4">
                        <p className="text-sm text-slate-400 uppercase tracking-widest font-bold">Question</p>
                        
                        {/* VOICE TOGGLE BUTTON (QUESTION SIDE) */}
                        {!showAnswer && (
                            <Button 
                              size="sm" 
                              variant={isListening ? "destructive" : "outline"} 
                              onClick={toggleListening}
                              className={`transition-all ${isListening ? "animate-pulse" : ""}`}
                            >
                               {isListening ? <Mic className="w-4 h-4 mr-1" /> : <MicOff className="w-4 h-4 mr-1" />}
                               {isListening ? "Listening..." : "Say Answer"}
                            </Button>
                        )}
                    </div>

                    <p className="text-3xl font-bold mb-4 text-slate-900 text-balance">{currentCard.question}</p>

                    {speechError && !showAnswer && <p role="alert" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{speechError}</p>}

                    {/* SHOW TRANSCRIPT IF SPOKEN */}
                    {spokenText && !showAnswer && (
                        <div className="mb-6 p-3 bg-blue-50 border border-blue-100 rounded text-blue-800 text-sm animate-in fade-in">
                            <span className="font-bold">You said:</span> "{spokenText}"
                        </div>
                    )}

                    {!showAnswer ? (
                        <Button onClick={() => setShowAnswer(true)} className="w-full h-14 text-lg bg-blue-600 hover:bg-blue-700 shadow-md">
                            Show Answer
                        </Button>
                    ) : (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2">
                            <div className="p-4 bg-green-50 border-l-4 border-green-500 rounded-r-lg">
                                <p className="text-sm text-green-700 uppercase tracking-widest mb-1 font-bold">Answer</p>
                                <p className="text-2xl font-bold text-green-900">{currentCard.answer}</p>
                                
                                {/* REPEAT TRANSCRIPT ON ANSWER SIDE FOR COMPARISON */}
                                {spokenText && (
                                    <div className="mt-4 pt-4 border-t border-green-200 text-sm text-green-800">
                                        <span className="font-bold block text-xs uppercase opacity-70 mb-1">Your Speech</span>
                                        "{spokenText}"
                                    </div>
                                )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <Button onClick={handleFlipWrong} variant="outline" className="h-14 text-lg border-2 border-red-200 text-red-600 hover:bg-red-50">
                                    <X className="w-5 h-5 mr-2" /> Missed It
                                </Button>
                                <Button onClick={handleFlipCorrect} className="h-14 text-lg bg-green-600 hover:bg-green-700 shadow-md">
                                    <Check className="w-5 h-5 mr-2" /> Got It! (+1)
                                </Button>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* --- TYPE MODE --- */}
            {gameMode === "type" && (
                <>
                    <p className="text-sm text-slate-400 uppercase tracking-widest mb-4 font-bold">Type the Answer</p>
                    <p className="text-3xl font-bold mb-8 text-slate-900 text-balance">{currentCard.question}</p>
                    
                    {/* FEEDBACK AREAS */}
                    {feedback === "wrong" && (
                        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm font-bold animate-in fade-in">
                            Incorrect. Try again or check spelling.
                        </div>
                    )}

                    {feedback === "correct" && (
                        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded text-green-700 text-sm font-bold animate-in fade-in">
                            Correct! +2 Coins
                        </div>
                    )}

                    {feedback === "skipped" && (
                        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded text-yellow-800 animate-in fade-in">
                            <span className="text-xs font-bold uppercase tracking-widest block mb-1">Missed</span>
                            <span className="font-bold text-lg">{currentCard.answer}</span>
                        </div>
                    )}

                    {/* INPUT FORM */}
                    <form onSubmit={handleTypeSubmit} className="space-y-4">
                        <label htmlFor="study-answer" className="sr-only">Your answer</label>
                        <Input id="study-answer"
                            autoFocus 
                            placeholder="Type answer here..." 
                            value={inputAnswer}
                            onChange={(e) => setInputAnswer(e.target.value)}
                            disabled={feedback === "correct" || feedback === "skipped"}
                            className="h-14 text-lg"
                        />
                        
                        {feedback === "idle" || feedback === "wrong" ? (
                            <Button type="submit" className="w-full h-14 text-lg bg-purple-600 hover:bg-purple-700 shadow-md">
                                Check Answer
                            </Button>
                        ) : null}
                    </form>
                    
                    {(feedback === "correct" || feedback === "skipped") && (
                         <Button onClick={nextCard} className="w-full h-14 text-lg bg-green-600 hover:bg-green-700 shadow-md animate-in zoom-in-50 mt-4">
                             Next Card &rarr;
                         </Button> 
                    )}
                        
                    {feedback !== "correct" && feedback !== "skipped" && (
                        <Button type="button" variant="ghost" onClick={handleTypeSkip} className="w-full text-slate-400 hover:text-red-500 mt-2">
                            Skip this card
                        </Button>
                    )}
                </>
            )}

          </Card>
        </div>
      </div>
    )
  }

  return null
}