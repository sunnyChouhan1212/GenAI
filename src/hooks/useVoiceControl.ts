import { useState, useRef, useCallback, useEffect } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function toSpokenText(raw: string): string {
  return raw
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

const AUTO_SPEAK_KEY = 'cymbalmart_auto_speak_v1';

export function useVoiceControl() {
  const [recognitionSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [synthesisSupported] = useState<boolean>(() => getSpeechSynthesisSupported());

  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_SPEAK_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onFinalRef = useRef<((transcript: string) => void) | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(AUTO_SPEAK_KEY, String(autoSpeak));
    } catch {
      // ignore storage errors
    }
  }, [autoSpeak]);

  const stopSpeaking = useCallback(() => {
    if (!synthesisSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    setIsSpeaking(false);
    setSpeakingId(null);
  }, [synthesisSupported]);

  const speak = useCallback(
    (text: string, id?: string) => {
      if (!synthesisSupported || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(toSpokenText(text));
        utterance.rate = 1;
        utterance.pitch = 1;
        utterance.lang = 'en-US';
        utterance.onstart = () => {
          setIsSpeaking(true);
          setSpeakingId(id ?? null);
        };
        utterance.onend = () => {
          setIsSpeaking(false);
          setSpeakingId(null);
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          setSpeakingId(null);
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setSpeakingId(null);
      }
    },
    [synthesisSupported]
  );

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(
    (onFinalTranscript: (transcript: string) => void) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError('Voice recognition is not supported in this browser. Type your request below.');
        return;
      }

      // Stop any ongoing speech before opening the mic so it doesn't transcribe itself
      stopSpeaking();

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }

      try {
        const recognition = new Ctor();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        onFinalRef.current = onFinalTranscript;
        recognitionRef.current = recognition;

        recognition.onstart = () => {
          setIsListening(true);
          setInterimTranscript('');
        };

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let interim = '';
          let finalText = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const text = result[0]?.transcript ?? '';
            if (result.isFinal) {
              finalText += text;
            } else {
              interim += text;
            }
          }

          if (interim) {
            setInterimTranscript(interim.trim());
          }
          if (finalText.trim()) {
            setInterimTranscript('');
            onFinalRef.current?.(finalText.trim());
          }
        };

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setVoiceError('Microphone access was blocked. Allow permission or type your request below.');
          } else if (event.error === 'no-speech') {
            setVoiceError('No speech detected. Try again or type your request below.');
          } else if (event.error === 'audio-capture') {
            setVoiceError('No microphone detected. Use the text box below instead.');
          } else if (event.error !== 'aborted') {
            setVoiceError('Voice input had an issue. You can continue using the text box below.');
          }
          setIsListening(false);
          setInterimTranscript('');
        };

        recognition.onend = () => {
          setIsListening(false);
          setInterimTranscript('');
        };

        recognition.start();
      } catch {
        setVoiceError('Could not start voice recognition. Use the text box below instead.');
        setIsListening(false);
      }
    },
    [stopSpeaking]
  );

  // Clean up on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      if (synthesisSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [synthesisSupported]);

  return {
    recognitionSupported,
    synthesisSupported,
    isListening,
    interimTranscript,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    isSpeaking,
    speakingId,
    autoSpeak,
    setAutoSpeak,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
