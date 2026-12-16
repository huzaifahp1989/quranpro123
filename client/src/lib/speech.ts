let currentAudio: HTMLAudioElement | null = null;

export const stopAudio = () => {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  // Also cancel TTS
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
};

export const speakText = (text: string, lang: string) => {
  stopAudio();
  if (!('speechSynthesis' in window)) return;

  const synth = window.speechSynthesis;
  
  const play = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.9;

    const voices = synth.getVoices();
    let voice = null;

    // 1. Exact match on lang code (e.g., 'ur-PK' === 'ur-PK')
    voice = voices.find(v => v.lang === lang);

    // 2. Match on base language (e.g., 'ur' matching 'ur-PK')
    if (!voice) {
      const baseLang = lang.split('-')[0];
      voice = voices.find(v => v.lang.startsWith(baseLang));
    }

    // 3. Special handling for Urdu - look for "Urdu" in the name if lang match fails
    // This helps if the browser reports a weird lang code but has a voice named "Urdu"
    if (!voice && lang.startsWith('ur')) {
      voice = voices.find(v => 
        v.name.toLowerCase().includes('urdu') || 
        v.lang.toLowerCase().includes('ur')
      );
    }

    // 4. Special handling for English - prefer higher quality voices
    if (lang.startsWith('en')) {
        const preferred = voices.find(v => 
            v.name.includes("Google US English") || 
            v.name.includes("Samantha") ||
            v.name.includes("Microsoft Zira")
        );
        if (preferred) voice = preferred;
    }

    if (voice) {
      utterance.voice = voice;
      console.log(`Using voice: ${voice.name} (${voice.lang}) for ${lang}`);
    } else {
      console.warn(`No specific voice found for ${lang}, using default.`);
    }

    synth.speak(utterance);
  };

  // Ensure voices are loaded
  if (synth.getVoices().length === 0) {
    synth.addEventListener('voiceschanged', () => {
      play();
    }, { once: true });
  } else {
    play();
  }
};

export const playTranslationAudio = (verseNumber: number, lang: 'ur' | 'en' | string, textFallback?: string) => {
  stopAudio();

  let audioUrl = '';
  if (lang === 'ur' || lang.startsWith('ur')) {
    audioUrl = `https://cdn.islamic.network/quran/audio/64/ur.khan/${verseNumber}.mp3`;
  } else if (lang === 'en' || lang.startsWith('en')) {
    audioUrl = `https://cdn.islamic.network/quran/audio/192/en.walk/${verseNumber}.mp3`;
  } else {
    if (textFallback) speakText(textFallback, lang);
    return;
  }

  currentAudio = new Audio(audioUrl);
  currentAudio.play().catch(e => {
    console.error("Audio play failed, falling back to TTS", e);
    if (textFallback) {
      speakText(textFallback, lang);
    }
  });
};

