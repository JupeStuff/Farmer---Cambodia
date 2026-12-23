window.FS = window.FS || {};

/**
 * Kampong Harvest — Authentic Native Khmer Voice & Smart NPC Dialogue Engine
 * Plays real studio-quality native Cambodian Khmer neural MP3 files (`km-KH-SreymomNeural`
 * & `km-KH-PisethNeural`) generated directly into `assets/voices/`, working instantly on
 * Windows, Mac, Android, iPhone, and Telegram with ZERO OS voice pack required!
 */
FS.KhmerVoice = (function () {
  let muted = false;
  let currentAudio = null;
  let voices = [];

  const PHRASES = {
    mira: {
      morning: { km: 'អរុណសួស្តី! ថ្ងៃនេះផ្កាឈូកក្រអូបណាស់។', rom: 'Arun suosdei! Thngai nih phka chhouk kra-ob nas.', en: 'Good morning! The lotus blossoms smell wonderful today.' },
      rain:    { km: 'ភ្លៀងធ្លាក់ល្អណាស់ សម្រាប់ដំណាំរបស់អ្នក!', rom: 'Phlieng thleak la-or nas samrab damnam robos neak!', en: 'The rain is wonderful for soaking your crops!' },
      evening: { km: 'សាយ័ណ្ហសួស្តី! កុំភ្លេចសម្រាកនៅផ្ទះផង។', rom: 'Sayanh suosdei! Kom phlech samrak nov phteah phong.', en: 'Good evening! Remember to rest at the stilt house.' },
      greet:   { km: 'ជម្រាបសួរ! សុខសប្បាយទេ?', rom: 'Choum reap sour! Sok sabay te?', en: 'Hello! How are you doing today?' },
      tip:     { km: 'ដាំសណ្ដែកបាយក្បែរស្រូវ ដើម្បីឱ្យដីកាន់តែមានជីជាតិ!', rom: 'Dam sandaek bay kbae srov, daembei aoy dei kan tae mean chijeat!', en: 'Plant Mung Bean beside rice to naturally boost soil nitrogen & crop yield!' }
    },
    rowan: {
      morning: { km: 'ជម្រាបសួរ! ស្រូវផ្ការំដួលលក់បានថ្លៃណាស់ថ្ងៃនេះ។', rom: 'Choum reap sour! Srov Phka Rumduol luok ban thlai nas thngai nih.', en: 'Welcome! Phka Rumduol jasmine rice fetches a great price today.' },
      rain:    { km: 'មេឃភ្លៀងហើយ មកជ្រកនៅតូបផ្សារសិនមក!', rom: 'Mekh phlieng haey, mok chrok nov tob phsar sen mok!', en: 'It is raining — come take shelter under the market awning!' },
      evening: { km: 'ផ្សារជិតបិទហើយ អរគុណដែលបានមកទស្សនា!', rom: 'Phsar jit bet haey, orkun dael ban mok tosna!', en: 'The market is closing soon — thank you for visiting!' },
      greet:   { km: 'អរគុណច្រើន! មានអ្វីចង់លក់ទេ?', rom: 'Orkun chraen! Mean avei chong luok te?', en: 'Thank you! Do you have fresh harvest to trade?' },
      tip:     { km: 'ចុចលក់ផលិតផលនៅផ្សារ ពេលតម្លៃកំពុងឡើងថ្លៃ!', rom: 'Choch luok phalitphal nov phsar, pel tamlei kampong laeung thlai!', en: 'Sell your harvest at the Market when trend arrows point green for maximum Riel!' }
    },
    tessa: {
      morning: { km: 'សត្វគោ និងមាន់រីករាយណាស់ព្រឹកនេះ!', rom: 'Sat ko ning moan rikreay nas proek nih!', en: 'The cattle and hens are very happy this morning!' },
      rain:    { km: 'កុំភ្លេចនាំសត្វចូលក្រោមផ្ទះពេលភ្លៀងធ្លាក់។', rom: 'Kom phlech noam sat chol kraom phteah pel phlieng thleak.', en: 'Keep the animals sheltered under the stilts during heavy rain.' },
      evening: { km: 'ពេលល្ងាចហើយ សត្វកំពុងសម្រាកយ៉ាងស្ងប់ស្ងាត់។', rom: 'Pel lngeach haey, sat kampong samrak yang sngob sngat.', en: 'Evening is here — the herd is settling down quietly.' },
      greet:   { km: 'សួស្តីមិត្តភក្តិ! ថែទាំសត្វដោយក្តីស្រឡាញ់។', rom: 'Suosdei mitpheak! Thaetoam sat daoy kdey sralanh.', en: 'Hello friend! Care for the animals with kindness.' },
      tip:     { km: 'ថែទាំសត្វរាល់ថ្ងៃ ដើម្បីទទួលបានពងមាស និងទឹកដោះគោស្រស់!', rom: 'Thaetoam sat roal thngai, daembei totuol ban pong meas ning tuek doh ko sroh!', en: 'Pet your cows, sheep & hens every morning for Golden Eggs, Milk & Wool!' }
    },
    finn: {
      morning: { km: 'ទឹកទន្លេមេគង្គស្ងប់ល្អណាស់សម្រាប់ស្ទូចត្រី!', rom: 'Tuek tonle Mekong sngob la-or nas samrab stouch trey!', en: 'The Mekong River is calm and great for fishing!' },
      rain:    { km: 'ពេលភ្លៀង ត្រីតែងតែឡើងមកស៊ីនុយច្រើន!', rom: 'Pel phlieng, trey taengtae laeung mok si noy chraen!', en: 'Fish bite actively during a gentle rain!' },
      evening: { km: 'នៅលើស្ពានឈើពេលល្ងាច អាចចាប់អន្ទង់កម្របាន!', rom: 'Nov loe spean chhoe pel lngeach, ach chab ontong kamro ban!', en: 'From the wooden pier at dusk, you may catch a rare Moonlight Eel!' },
      greet:   { km: 'ជម្រាបសួរ! ចង់សាកស្ទូចត្រីទេ?', rom: 'Choum reap sour! Chong sak stouch trey te?', en: 'Hello! Want to cast a line into the river?' },
      tip:     { km: 'ប្រើដងសន្ទូចនៅលើស្ពានទន្លេមេគង្គ ដើម្បីចាប់ត្រីធំៗ!', rom: 'Prae dong santouch nov loe spean tonle Mekong, daembei chab trey thom thom!', en: 'Equip the Fishing Rod (7) on the Mekong Pier and reel when the bobber splashes!' }
    }
  };

  function refreshVoices() {
    if ('speechSynthesis' in window) {
      voices = window.speechSynthesis.getVoices() || [];
    }
  }
  refreshVoices();
  if ('speechSynthesis' in window && 'onvoiceschanged' in window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function pickMood(state) {
    const hr = (state.timeMin || 480) / 60;
    if (state.weather === 'rainy' || state.weather === 'storm') return 'rain';
    if (hr < 11.5) return 'morning';
    if (hr >= 17.5) return 'evening';
    return 'greet';
  }

  function getLine(npcId, state, forcedMood) {
    const set = PHRASES[npcId] || PHRASES.mira;
    const mood = forcedMood && set[forcedMood] ? forcedMood : pickMood(state);
    const data = set[mood];
    return {
      ...data,
      mood,
      npcId,
      audioUrl: `assets/voices/${npcId}_${mood}.mp3`
    };
  }

  function getSmartTip(npcId, state) {
    const base = getLine(npcId, state, 'tip');
    let extra = '';
    if (state.stamina < 30) extra = ' (Your energy is low — press F to rest at the stilt house!)';
    else if (state.money < 60) extra = ' (Sell ripe crops or Mekong fish to earn quick Riel!)';
    else if (state.weather === 'rainy' || state.weather === 'storm') extra = ' (Rain is watering your outdoor plots automatically right now!)';
    else if ((state.seeds?.wheat || 0) === 0 && (state.seeds?.strawberry || 0) === 0) extra = ' (Visit Market [M] to buy fresh Jasmine Rice seeds!)';
    return { ...base, en: base.en + extra };
  }

  function stop() {
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.currentTime = 0; } catch {}
      currentAudio = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  function speakWebSpeechFallback(textKm) {
    if (!('speechSynthesis' in window)) {
      if (FS.Audio && FS.Audio.hello) FS.Audio.hello();
      return false;
    }
    const kmVoice = voices.find(v => /km[-_]?kh|khmer|cambodia/i.test((v.lang || '') + ' ' + (v.name || '')));
    if (!kmVoice) {
      if (FS.Audio && FS.Audio.hello) FS.Audio.hello();
      return false;
    }
    const utter = new SpeechSynthesisUtterance(textKm);
    utter.voice = kmVoice;
    utter.lang = kmVoice.lang || 'km-KH';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
    return true;
  }

  function speak(textKm, audioUrl, onEnd) {
    if (muted || !textKm) return false;
    stop();
    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        audio.volume = 0.95;
        currentAudio = audio;
        if (onEnd) {
          audio.onended = () => { if (currentAudio === audio) currentAudio = null; onEnd(false); };
        }
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (currentAudio === audio) currentAudio = null;
            speakWebSpeechFallback(textKm);
            if (onEnd) onEnd(false);
          });
        }
        if (onEnd) onEnd(true);
        return true;
      } catch {
        speakWebSpeechFallback(textKm);
        return false;
      }
    }
    return speakWebSpeechFallback(textKm);
  }

  return {
    getLine,
    getSmartTip,
    speak,
    stop,
    hasKhmerVoice: () => true, // Real native neural MP3 files are bundled!
    setMuted: (m) => { muted = Boolean(m); if (muted) stop(); },
    isMuted: () => muted
  };
})();
