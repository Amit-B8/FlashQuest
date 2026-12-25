"use client"

import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { 
  ArrowLeft, Plus, Save, Pencil, Trash2, ChevronDown, ChevronUp, Upload, X 
} from "lucide-react"
import { IMAGE_ACCEPT } from "@/lib/image-validation"
import { useImageUpload } from "@/hooks/use-image-upload"
import { cardSchema, setsSchema, validationMessage } from "@/lib/validation"
import { useSets, Flashcard } from "@/hooks/use-sets" // This imports the type we just fixed

type CreateSetProps = {
  onBack: () => void
  onDirtyChange?: (dirty: boolean) => void
}

export function CreateSet({ onBack, onDirtyChange }: CreateSetProps) {
  const { addSet, sets, error: setsError, updateCard, deleteCard, addCardToSet } = useSets()
  
  // Form State
  const [setName, setSetName] = useState("")
  const [currentQuestion, setCurrentQuestion] = useState("")
  const [currentAnswer, setCurrentAnswer] = useState("")
  const [currentImage, setCurrentImage] = useState<string | undefined>(undefined)
  
  // Data State: Explicitly using Flashcard type
  const [draftEditIndex, setDraftEditIndex] = useState<number | null>(null)
  const [cards, setCards] = useState<Flashcard[]>([])
  
  // UI State
  const [expandedSetId, setExpandedSetId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // --- ADDED: MODAL STATE FOR EDITING ---
  const modalFileInputRef = useRef<HTMLInputElement>(null)
  const modalTrigger = useRef<HTMLElement | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingCardIndex, setEditingCardIndex] = useState<number | null>(null)
  const [editingSetId, setEditingSetId] = useState<string | null>(null)
  const [formQuestion, setFormQuestion] = useState("")
  const [formAnswer, setFormAnswer] = useState("")
  const [formImage, setFormImage] = useState<string | undefined>(undefined)
  const modalUpload = useImageUpload(setFormImage)
  const draftUpload = useImageUpload(setCurrentImage)

  const modalOriginal = useRef("")
  const modalDirty = isModalOpen && (modalUpload.busy || JSON.stringify([formQuestion, formAnswer, formImage]) !== modalOriginal.current)
  const hasCardInput = draftUpload.busy || !!(currentQuestion || currentAnswer || currentImage || draftEditIndex !== null)
  const dirty = !!(setName || cards.length || hasCardInput || modalDirty)
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])
  const clearCardInput = () => {
    draftUpload.cancel()
    setCurrentQuestion(""); setCurrentAnswer(""); setCurrentImage(undefined); setDraftEditIndex(null)
  }
  const cancelCardEdit = () => {
    if (!hasCardInput || confirm("Discard the unsaved changes to this card?")) clearCardInput()
  }
  const closeModal = () => {
    if (!modalDirty || confirm("Discard the unsaved changes to this card?")) { modalUpload.cancel(); setIsModalOpen(false) }
  }

  // --- ADDED: MODAL & EXISTING CARD HANDLERS ---
  const openEditModal = (e: React.MouseEvent, setId: string, index: number, card: Flashcard) => {
    modalTrigger.current = e.currentTarget as HTMLElement
    e.stopPropagation() // Prevents the set from collapsing when you click edit
    modalUpload.cancel()
    setEditingSetId(setId)
    setEditingCardIndex(index)
    modalOriginal.current = JSON.stringify([card.question, card.answer, card.image])
    setFormQuestion(card.question)
    setFormAnswer(card.answer)
    setFormImage(card.image)
    setIsModalOpen(true)
  }

  const openAddModal = (e: React.MouseEvent, setId: string) => {
    modalTrigger.current = e.currentTarget as HTMLElement
    e.stopPropagation()
    modalUpload.cancel()
    setEditingSetId(setId)
    setEditingCardIndex(null) // null means we are adding
    modalOriginal.current = JSON.stringify(["", "", undefined])
    setFormQuestion("")
    setFormAnswer("")
    setFormImage(undefined)
    setIsModalOpen(true)
  }

  const handleModalImageUpload = modalUpload.select

  const handleSaveModalCard = () => {
    if (!editingSetId || modalUpload.busy) return
    try {
      const newCard = cardSchema.parse({ question: formQuestion.trim(), answer: formAnswer.trim(), image: formImage })
      if (editingCardIndex !== null) updateCard(editingSetId, editingCardIndex, newCard)
      else addCardToSet(editingSetId, newCard)
      setIsModalOpen(false)
    } catch (error) { alert(validationMessage(error)) }
  }

  const handleDeleteExistingCard = (e: React.MouseEvent, setId: string, index: number) => {
    e.stopPropagation()
    if (confirm("Delete this card permanently?")) {
      try { deleteCard(setId, index) } catch (error) { alert(validationMessage(error)) }
    }
  }

  // --- IMAGE HANDLING LOGIC ---
  const handleImageUpload = draftUpload.select

  const handleAddCard = () => {
    if (draftUpload.busy) return
    try {
      const card = cardSchema.parse({
        id: draftEditIndex === null ? crypto.randomUUID() : cards[draftEditIndex].id,
        question: currentQuestion, answer: currentAnswer, image: currentImage,
      })
      const next = draftEditIndex === null ? [...cards, card] : cards.map((original, index) => index === draftEditIndex ? card : original)
      setCards(setsSchema.parse([{ id: "draft", name: setName, cards: next }])[0].cards)
      clearCardInput()
    } catch (error) { alert(validationMessage(error)) }
  }

  const handleEditCard = (index: number) => {
    if (hasCardInput && !confirm("Discard your current card edits and edit this card instead?")) return
    draftUpload.cancel()
    const cardToEdit = cards[index]
    setDraftEditIndex(index)
    setCurrentQuestion(cardToEdit.question)
    setCurrentAnswer(cardToEdit.answer)
    setCurrentImage(cardToEdit.image)
    
  }

  const handleDeleteCard = (index: number) => {
    if (!confirm("Delete this draft card?")) return
    if (draftEditIndex === index) clearCardInput()
    else if (draftEditIndex !== null && draftEditIndex > index) setDraftEditIndex(draftEditIndex - 1)
    const newCards = cards.filter((_, i) => i !== index)
    setCards(newCards)
  }

  const handleSaveSet = () => {
    if (hasCardInput) { alert("Save or cancel the card you are editing before saving the set."); return }
    if (setName.trim() && cards.length > 0) {
      const formattedName = setName.trim()
      const nameExists = sets.some(
        (s) => s.name.toLowerCase() === formattedName.toLowerCase()
      )

      if (nameExists) {
        alert("A set with this name already exists!")
        return
      }

      try {
        addSet({
          id: crypto.randomUUID(),
          name: formattedName,
          cards,
        })
        onDirtyChange?.(false)
        onBack()
      } catch (error) {
        alert(validationMessage(error))
      }
    }
  }

  const toggleSet = (id: string) => {
    if (expandedSetId === id) {
      setExpandedSetId(null)
    } else {
      setExpandedSetId(id)
    }
  }

  return (
    <div className="min-h-screen min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6 relative z-10">
      {setsError && <p role="alert" className="mb-4 rounded bg-white p-3 text-red-700">{setsError}</p>}
      {draftUpload.busy && <p role="status" className="rounded bg-white p-3">Checking image...</p>}
      {/* --- ADDED: EDIT MODAL OVERLAY --- */}
      <Dialog open={isModalOpen} onOpenChange={(open) => { if (!open) closeModal() }}>
        <DialogContent className="min-w-0 sm:max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6 bg-white [overflow-wrap:anywhere]"
            onPointerDownOutside={(event) => { event.preventDefault(); event.detail.originalEvent.preventDefault(); closeModal() }}
            onCloseAutoFocus={(event) => { event.preventDefault(); modalTrigger.current?.focus() }}>
            <DialogDescription className="sr-only">Edit the question, optional image, and answer, then save your card.</DialogDescription>
            <DialogTitle className="text-xl font-bold pr-6">
              {editingCardIndex !== null ? "Edit Card" : "Add New Card"}
            </DialogTitle>
            
            <div className="space-y-4">
              <div>
                <label htmlFor="create-modal-question" className="text-sm font-medium text-slate-500 mb-1 block">Question</label>
                <Textarea 
                  id="create-modal-question" value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)} 
                  className="min-h-[80px]"
                />
              </div>

              <div>
                <label htmlFor="create-modal-image" className="text-sm font-medium text-slate-500 mb-1 block">Image (Optional)</label>
                <p className="mb-2 text-xs text-slate-600">PNG, JPEG, WebP or GIF; up to 500 KB and 2048 x 2048 pixels.</p>
                <div className="flex flex-wrap items-center gap-4">
                  <Button 
                    type="button" variant="outline" size="sm" 
                    onClick={() => modalFileInputRef.current?.click()}
                    className="bg-slate-50 border-dashed border-2 text-slate-500"
                  >
                    <Upload className="w-4 h-4 mr-2" /> {formImage ? "Change Image" : "Upload Image"}
                  </Button>
                  
                  <input 
                    id="create-modal-image" type="file" ref={modalFileInputRef} className="hidden"
                    accept={IMAGE_ACCEPT} onChange={handleModalImageUpload}
                  />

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
                <label htmlFor="create-modal-answer" className="text-sm font-medium text-slate-500 mb-1 block">Answer</label>
                <Textarea 
                  id="create-modal-answer" value={formAnswer}
                  onChange={(e) => setFormAnswer(e.target.value)} 
                  className="min-h-[80px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <Button variant="ghost" onClick={closeModal}>Cancel</Button>
              <Button onClick={handleSaveModalCard} disabled={modalUpload.busy || !formQuestion || !formAnswer}>{modalUpload.busy ? "Checking image..." : "Save Card"}</Button>
            </div>
          </DialogContent>
      </Dialog>
      <div className="max-w-3xl mx-auto">
        
        {/* Header */}
        <div className="bg-white/90 backdrop-blur-md p-4 rounded-xl shadow-sm mb-8 border border-white/50">
          <Button variant="ghost" onClick={onBack} className="mb-2 pl-0 hover:bg-transparent">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Home
          </Button>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            Create Flashcard Set
          </h1>
        </div>

        {/* INPUT FORM */}
        <Card className="min-w-0 p-4 sm:p-6 mb-6 bg-white/95 backdrop-blur shadow-lg">
          <label htmlFor="draft-set-name" className="mb-1 block text-sm font-medium">Set name</label>
          <Input id="draft-set-name"
            placeholder="Set Name (e.g., Spanish Vocab, Anatomy)"
            value={setName}
            onChange={(e) => setSetName(e.target.value)}
            className="text-lg mb-6"
          />

          <div className="space-y-4">
            <div>
                <label htmlFor="draft-question" className="text-xs font-bold uppercase text-slate-400 mb-1 block">Question</label>
                <Textarea
                    placeholder="Enter question text..."
                    id="draft-question" value={currentQuestion}
                    onChange={(e) => setCurrentQuestion(e.target.value)}
                    className="min-h-[80px]"
                />
            </div>

            {/* IMAGE UPLOADER UI */}
            <div>
                <label htmlFor="draft-image" className="text-xs font-bold uppercase text-slate-400 mb-1 block">Image (Optional)</label>
                <p className="mb-2 text-xs text-slate-600">PNG, JPEG, WebP or GIF; up to 500 KB and 2048 x 2048 pixels.</p>
                <div className="flex flex-wrap items-center gap-4">
                    <Button 
                        type="button" variant="outline" size="sm" 
                        onClick={() => fileInputRef.current?.click()}
                        className="bg-slate-50 border-dashed border-2 text-slate-500"
                    >
                        <Upload className="w-4 h-4 mr-2" /> 
                        {currentImage ? "Change Image" : "Upload Image"}
                    </Button>
                    
                    <input 
                        id="draft-image" type="file" ref={fileInputRef} className="hidden"
                        accept={IMAGE_ACCEPT} onChange={handleImageUpload}
                    />

                    {currentImage && (
                       <div className="relative w-12 h-12 rounded border overflow-hidden group">
                          <img src={currentImage} alt="Preview" className="w-full h-full object-cover" />
                          <button type="button" aria-label="Remove image"
                             onClick={() => { draftUpload.cancel(); setCurrentImage(undefined) }}
                             className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 transition-opacity"
                          >
                             <X className="w-4 h-4 text-white" />
                          </button>
                       </div>
                    )}
                </div>
            </div>

            <div>
                <label htmlFor="draft-answer" className="text-xs font-bold uppercase text-slate-400 mb-1 block">Answer</label>
                <Textarea
                    placeholder="Enter answer text..."
                    id="draft-answer" value={currentAnswer}
                    onChange={(e) => setCurrentAnswer(e.target.value)}
                    className="min-h-[80px]"
                />
            </div>

            <Button 
                onClick={handleAddCard} 
                disabled={draftUpload.busy || !currentQuestion || !currentAnswer || !setName.trim()}
                className="w-full bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="w-4 h-4 mr-2" />
              {draftEditIndex !== null ? "Save Card Changes" : setName.trim() ? "Add Card" : "Name your set first"}
            </Button>
            {hasCardInput && <Button variant="outline" onClick={cancelCardEdit} className="w-full">Cancel Card Changes</Button>}
          </div>
        </Card>

        {/* DRAFT CARDS LIST */}
        {cards.length > 0 && (
          <Card className="min-w-0 p-4 sm:p-6 mb-6 bg-white/95 backdrop-blur shadow-lg">
            <h3 className="font-bold text-lg mb-4">Cards in this set ({cards.length})</h3>
            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2">
              {cards.map((card, index) => (
                <div key={index} className="p-3 bg-slate-100 rounded-lg border border-slate-200 flex justify-between items-center group">
                  <div className="min-w-0 flex items-start gap-3 flex-1">
                    {card.image && (
                        <div className="w-10 h-10 bg-white rounded border flex-shrink-0 overflow-hidden">
                            <img src={card.image} alt="Thumb" className="w-full h-full object-cover" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="font-medium text-sm text-slate-500">Q: {card.question}</p>
                        <p className="text-sm font-semibold text-slate-800">A: {card.answer}</p>
                    </div>
                  </div>
                  
                  <div className="flex gap-1 flex-shrink-0 ml-2">
                    <Button 
                      aria-label={"Edit draft card " + (index + 1)} size="icon" variant="ghost" onClick={() => handleEditCard(index)}
                      className="h-8 w-8 text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button 
                      aria-label={"Delete draft card " + (index + 1)} size="icon" variant="ghost" onClick={() => handleDeleteCard(index)}
                      className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Button
          onClick={handleSaveSet}
          disabled={draftUpload.busy || !setName.trim() || cards.length === 0}
          className="w-full h-14 text-lg bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-xl mb-12"
        >
          <Save className="w-5 h-5 mr-2" />
          Save Set
        </Button>

        {/* EXISTING SETS */}
        {sets.length > 0 && (
          <div>
            <div className="bg-white/90 backdrop-blur-md p-3 rounded-t-xl border-b border-slate-200 inline-block">
               <h3 className="font-bold text-slate-700">Your Existing Sets</h3>
            </div>
            
            <div className="grid min-w-0 gap-4 bg-white/50 p-3 sm:p-6 rounded-b-xl rounded-tr-xl border border-white/50 backdrop-blur-sm">
              {sets.map((set) => {
                const isOpen = expandedSetId === set.id
                return (
                  <Card key={set.id} className={`bg-white shadow-sm transition-all overflow-hidden ${isOpen ? 'ring-2 ring-blue-400' : 'hover:shadow-md'}`}>
                    <button type="button" aria-expanded={isOpen} aria-controls={"set-cards-" + encodeURIComponent(set.id)}
                      aria-label={(isOpen ? "Collapse " : "Expand ") + set.name} onClick={() => toggleSet(set.id)}
                      className="w-full text-left p-4 sm:p-6 flex gap-3 justify-between items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600">
                      <span className="min-w-0 flex-1">
                        <span className="block text-xl font-bold text-slate-800">{set.name}</span>
                        <span className="block text-sm text-muted-foreground">{set.cards.length} cards</span>
                      </span>
                      <span aria-hidden="true" className="shrink-0 text-slate-400">
                        {isOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </span>
                    </button>

                    {isOpen && (
                      <div id={"set-cards-" + encodeURIComponent(set.id)} className="bg-slate-50 border-t border-slate-100 p-4 animate-in slide-in-from-top-2">
                        
                        {/* --- ADDED: The Add Card Button Header --- */}
                        <div className="flex flex-wrap gap-3 justify-between items-center mb-3">
                          <p className="text-xs font-bold text-slate-400 uppercase">Cards Preview</p>
                          <Button size="sm" variant="outline" onClick={(e) => openAddModal(e, set.id)} className="h-7 text-xs">
                            <Plus className="w-3 h-3 mr-1" /> Add Card
                          </Button>
                        </div>

                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                          {set.cards.map((c, i) => (
                            <div key={i} className="text-sm p-2 bg-white border rounded shadow-sm flex items-center justify-between gap-3">
                              
                              {/* ADDED flex-1 HERE TO FIX SPACING */}
                              <div className="min-w-0 flex items-start gap-3 flex-1">
                                {c.image && (
                                  <div className="w-8 h-8 bg-slate-100 rounded border flex-shrink-0 overflow-hidden">
                                      <img src={c.image} alt="Thumb" className="w-full h-full object-cover" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                    <span className="font-bold text-blue-600">Q:</span> {c.question} <br/>
                                    <span className="font-bold text-green-600">A:</span> {c.answer}
                                </div>
                              </div>
                              {/* --- ADDED: EDIT/DELETE BUTTONS FOR EXISTING CARDS --- */}
                              <div className="flex gap-1 flex-shrink-0">
                                <Button 
                                  size="icon" variant="ghost" className="h-6 w-6" 
                                  aria-label={"Edit card " + (i + 1) + " in " + set.name} onClick={(e) => openEditModal(e, set.id, i, c)}
                                >
                                  <Pencil className="w-3 h-3 text-slate-400 hover:text-blue-600" />
                                </Button>
                                <Button 
                                  size="icon" variant="ghost" className="h-6 w-6" 
                                  aria-label={"Delete card " + (i + 1) + " in " + set.name} onClick={(e) => handleDeleteExistingCard(e, set.id, i)}
                                >
                                  <Trash2 className="w-3 h-3 text-slate-400 hover:text-red-600" />
                                </Button>
                              </div>
                              </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}