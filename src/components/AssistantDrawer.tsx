import { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  X,
  Send,
  RotateCcw,
  Plus,
  ShoppingBag,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
} from 'lucide-react';
import type { CatalogItem } from '../types';
import {
  ASSISTANT_QUICK_PROMPTS,
  type AssistantAction,
  type AssistantMessage,
} from '../utils/assistantBot';
import { formatCurrency } from '../utils/plannerAgent';
import { useVoiceControl } from '../hooks/useVoiceControl';

interface AssistantDrawerProps {
  messages: AssistantMessage[];
  onSendMessage: (text: string) => void;
  onResetChat: () => void;
  onAction: (action: AssistantAction) => void;
  onAddProductToCart: (product: CatalogItem) => void;
  onAddProductToPlan: (product: CatalogItem) => void;
}

export function AssistantDrawer({
  messages,
  onSendMessage,
  onResetChat,
  onAction,
  onAddProductToCart,
  onAddProductToPlan,
}: AssistantDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastSpokenIdRef = useRef<string | null>(messages[messages.length - 1]?.id ?? null);

  const {
    recognitionSupported,
    synthesisSupported,
    isListening,
    interimTranscript,
    voiceError,
    clearVoiceError,
    isSpeaking,
    speakingId,
    autoSpeak,
    setAutoSpeak,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  } = useVoiceControl();

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    } else {
      stopListening();
      stopSpeaking();
    }
  }, [isOpen, messages.length, stopListening, stopSpeaking]);

  // Read new assistant replies aloud when auto-speak is enabled and drawer is open
  useEffect(() => {
    if (!isOpen || !autoSpeak || !synthesisSupported) return;
    const latest = messages[messages.length - 1];
    if (!latest || latest.role !== 'assistant') return;
    if (latest.id === lastSpokenIdRef.current) return;

    lastSpokenIdRef.current = latest.id;
    const speechParts = [latest.text];
    if (latest.bullets && latest.bullets.length > 0 && latest.bullets.length <= 3) {
      speechParts.push(latest.bullets.join('. '));
    }
    speak(speechParts.join('. '), latest.id);
  }, [messages, isOpen, autoSpeak, synthesisSupported, speak]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean) return;
    clearVoiceError();
    onSendMessage(clean);
    setInput('');
  };

  const handleToggleVoice = () => {
    if (isListening) {
      stopListening();
      return;
    }
    startListening((spokenTranscript) => {
      onSendMessage(spokenTranscript);
    });
  };

  const handleReplay = (msg: AssistantMessage) => {
    if (isSpeaking && speakingId === msg.id) {
      stopSpeaking();
      return;
    }
    const text = [msg.text, ...(msg.bullets ?? [])].join('. ');
    speak(text, msg.id);
  };

  return (
    <>
      {/* Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open CymbalMart Assistant"
          className="fixed right-5 bottom-5 z-40 inline-flex h-11 items-center gap-2 bg-[#1B4332] px-4 text-xs font-medium text-white shadow-lg transition-colors hover:bg-[#143225] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4332]"
        >
          <MessageSquare className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span className="hidden sm:inline whitespace-nowrap">CymbalMart Assistant</span>
        </button>
      )}

      {/* Docked Chat Panel */}
      {isOpen && (
        <section
          aria-label="CymbalMart Assistant chat"
          role="dialog"
          className="fixed right-0 bottom-0 z-50 flex h-[min(620px,calc(100vh-1rem))] w-full flex-col border border-[#D5D7D3] bg-white shadow-2xl sm:right-5 sm:bottom-5 sm:w-[400px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E3E4E1] bg-[#F9F9F8] px-4 py-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-medium text-[#141619] leading-tight">
                CymbalMart Assistant
              </h2>
              <p className="text-[11px] text-[#565B63]">
                Voice & text · Local rule-based helper
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {synthesisSupported && (
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopSpeaking();
                    setAutoSpeak((v) => !v);
                  }}
                  aria-label={autoSpeak ? 'Mute spoken replies' : 'Read replies aloud'}
                  title={autoSpeak ? 'Spoken replies on' : 'Spoken replies muted'}
                  className={`flex h-8 w-8 items-center justify-center transition-colors hover:bg-[#EFEFED] ${
                    autoSpeak ? 'text-[#1B4332]' : 'text-[#8B9098]'
                  }`}
                >
                  {autoSpeak ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  onResetChat();
                }}
                aria-label="Reset chat conversation"
                title="Reset conversation"
                className="flex h-8 w-8 items-center justify-center text-[#565B63] hover:bg-[#EFEFED] hover:text-[#141619]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close CymbalMart Assistant"
                className="flex h-8 w-8 items-center justify-center text-[#565B63] hover:bg-[#EFEFED] hover:text-[#141619]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.map((msg) => {
              const speakingThis = isSpeaking && speakingId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#1B4332] px-3.5 py-2 text-white'
                        : 'border border-[#E3E4E1] bg-[#F9F9F8] px-3.5 py-2.5 text-[#141619]'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.bullets && msg.bullets.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-[#E3E4E1] pt-2 text-xs text-[#3F444B]">
                        {msg.bullets.map((line, i) => (
                          <li key={i} className="leading-snug">
                            · {line}
                          </li>
                        ))}
                      </ul>
                    )}

                    {msg.products && msg.products.length > 0 && (
                      <ul className="mt-2.5 space-y-2 border-t border-[#E3E4E1] pt-2.5">
                        {msg.products.map((product) => (
                          <li
                            key={product.id}
                            className="flex items-center justify-between gap-2 bg-white p-2 border border-[#E3E4E1]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[#141619]">
                                {product.name}
                              </p>
                              <p className="text-[11px] text-[#565B63] tabular-nums">
                                {formatCurrency(product.price)} · {product.unitLabel}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onAddProductToPlan(product)}
                                title="Add to active plan"
                                className="inline-flex h-7 items-center gap-0.5 border border-[#E3E4E1] px-2 text-[11px] font-medium text-[#141619] hover:border-[#1B4332] hover:text-[#1B4332]"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Plan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onAddProductToCart(product)}
                                title="Add to shopping bag"
                                className="inline-flex h-7 w-7 items-center justify-center bg-[#1B4332] text-white hover:bg-[#143225]"
                              >
                                <ShoppingBag className="h-3 w-3" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {msg.actions.map((action, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onAction(action)}
                            className="border border-[#1B4332]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B4332] transition-colors hover:bg-[#1B4332] hover:text-white whitespace-nowrap"
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-2 text-[10px] text-[#8B9098] tabular-nums">
                    <span>
                      {msg.role === 'user' ? 'You' : 'Assistant'} · {msg.timestamp}
                    </span>
                    {msg.role === 'assistant' && synthesisSupported && (
                      <button
                        type="button"
                        onClick={() => handleReplay(msg)}
                        aria-label={speakingThis ? 'Stop speaking message' : 'Read message aloud'}
                        className="inline-flex items-center gap-1 text-[#565B63] hover:text-[#1B4332]"
                      >
                        {speakingThis ? (
                          <>
                            <Square className="h-2.5 w-2.5 fill-current" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3 w-3" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {/* Live Listening / Fallback Notice */}
          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-2 border-t border-[#1B4332]/25 bg-[#E9F0EC] px-4 py-2 text-xs text-[#1B4332]"
            >
              <div className="min-w-0 truncate">
                <span className="font-medium">Listening…</span>{' '}
                <span className="text-[#143225]">
                  {interimTranscript || 'Speak your request now'}
                </span>
              </div>
              <button
                type="button"
                onClick={stopListening}
                className="shrink-0 font-medium underline underline-offset-2"
              >
                Stop
              </button>
            </div>
          )}

          {!isListening && voiceError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 border-t border-[#E3E4E1] bg-[#FDF2F2] px-4 py-2 text-[11px] text-[#9B2C2C]"
            >
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={clearVoiceError}
                aria-label="Dismiss voice notice"
                className="shrink-0 font-medium hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {!isListening && !voiceError && !recognitionSupported && (
            <div className="border-t border-[#E3E4E1] bg-[#F9F9F8] px-4 py-1.5 text-[11px] text-[#565B63]">
              Voice input unavailable in this browser — type your message below.
            </div>
          )}

          {/* Quick prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#ECECE9] bg-[#F9F9F8] px-3 py-2">
            {ASSISTANT_QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendMessage(prompt)}
                className="shrink-0 border border-[#E3E4E1] bg-white px-2.5 py-1 text-[11px] text-[#3F444B] transition-colors hover:border-[#1B4332] hover:text-[#1B4332] whitespace-nowrap"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input + Voice Mic + Send */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-[#E3E4E1] bg-white p-3"
          >
            <button
              type="button"
              onClick={handleToggleVoice}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              title={
                recognitionSupported
                  ? isListening
                    ? 'Stop listening'
                    : 'Speak a request'
                  : 'Voice input unavailable — use text'
              }
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center border transition-colors ${
                isListening
                  ? 'border-[#1B4332] bg-[#1B4332] text-white'
                  : recognitionSupported
                  ? 'border-[#D5D7D3] bg-[#F9F9F8] text-[#141619] hover:border-[#1B4332] hover:text-[#1B4332]'
                  : 'border-[#E3E4E1] bg-[#F9F9F8] text-[#8B9098]'
              }`}
            >
              {isListening ? (
                <MicOff className="h-3.5 w-3.5" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening ? 'Listening… or type manually' : 'Speak or type your request...'
              }
              className="h-9 flex-1 border border-[#D5D7D3] bg-[#F9F9F8] px-3 text-xs text-[#141619] placeholder:text-[#8B9098] focus:border-[#1B4332] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center bg-[#1B4332] text-white transition-colors hover:bg-[#143225]"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
