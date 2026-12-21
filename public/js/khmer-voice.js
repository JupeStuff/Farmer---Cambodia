window.FS = window.FS || {};

/**
 * Kampong Harvest — Authentic Khmer Voice & Smart NPC Dialogue Engine
 * Uses Web Speech API (`km-KH`) when available on Android / iOS / Windows / Chrome,
 * paired with Khmer script, Romanized pronunciation, English subtitle, and a gentle
 * warm fallback chime if no OS Khmer voice pack is installed.
 */
FS.KhmerVoice = (function () {
  let muted = false;
  let voices = [];

  const PHRASES = {
    mira: {
      morning: { km: 'អរុណសួស្តី! ថ្ងៃនេះផ្កាឈូកក្រអូបណាស់។', rom: 'Arun suosdei! Thngai nih phka chhouk kra-ob nas.', en: 'Good morning! The lotus blossoms smell wonderful today.' },
      rain:    { km: 'ភ្លៀងធ្លាក់ល្អណាស់ សម្រាប់ដំណាំរបស់អ្នក!', rom: 'Phlieng thleak la-or nas samrab damnam robos neak!', en: 'The rain is wonderful for soaking your crops!' },
      evening: { km: 'សាយ័ណ្ហសួស្តី! កុំភ្លេចសម្រាកនៅផ្ទះផង។', rom: 'Sayanh suosdei! Kom phlech samrak nov phteah phong.', en: 'Good evening! Remember to rest at the stilt house.' },
      greet:   { km: 'ជម្រាបសួរ! សុខសប្បាយទេ?', rom: 'Choum reap sour! Sok sabay te?', en: 'Hello! How are you doing today?' }
    },
    rowan: {
      morning: { km: 'ជម្រាបសួរ! ស្រូវផ្ការំដួលលក់បានថ្លៃណាស់ថ្ងៃនេះ។', rom: 'Choum reap sour! Srov Phka Rumduol luok ban thlai nas thngai nih.', en: 'Welcome! Phka Rumduol jasmine rice fetches a great price today.' },
      rain:    { km: 'មេឃភ្លៀងហើយ មកជ្រកនៅតូបផ្សារសិនមក!', rom: 'Mekh phlieng haey, mok chrok nov tob phsar sen mok!', en: 'It is raining — come take shelter under the market awning!' },
      evening: { km: 'ផ្សារជិតបិទហើយ អរគុណដែលបានមកទស្សនា!', rom: 'Phsar jit bet haey, orkun dael ban mok tosna!', en: 'The market is closing soon — thank you for visiting!' },
      greet:   { km: 'អរគុណច្រើន! មានអ្វីចង់លក់ទេ?', rom: 'Orkun chraen! Mean avei chong luok te?', en: 'Thank you! Do you have fresh harvest to trade?' }
    },
    tessa: {
      morning: { km: 'សត្វគោ និងមាន់រីករាយណាស់ព្រឹកនេះ!', rom: 'Sat ko ning moan rikreay nas proek nih!', en: 'The cattle and hens are very happy this morning!' },
      rain:    { km: 'កុំភ្លេចនាំសត្វចូលក្រោមផ្ទះពេលភ្លៀងធ្លាក់។', rom: 'Kom phlech noam sat chol kraom phteah pel phlieng thleak.', en: 'Keep the animals sheltered under the stilts during heavy rain.' },
      evening: { km: 'ពេលល្ងាចហើយ សត្វកំពុងសម្រាកយ៉ាងស្ងប់ស្ងាត់។', rom: 'Pel Ingeach haey, sat kampong samrak yang sngob sngat.', en: 'Evening is here — the herd is settling down quietly.' },
      greet:   { km: 'សួស្តីមិត្តភក្តិ! ថែទាំសត្វដោយក្តីស្រឡាញ់។', rom: 'Suosdei mitpheak! Thaetoam sat daoy kdey sralanh.', en: 'Hello friend! Care for the animals with kindness.' }
    },
    finn: {
      morning: { km: 'ទឹកទន្លេមេគង្គស្ងប់ល្អណាស់សម្រាប់ស្ទូចត្រី!', rom: 'Tuek tonle Mekong sngob la-or nas samrab stouch trey!', en: 'The Mekong River is calm and great for fishing!' },
      rain:    { km: 'ពេលភ្លៀង ត្រីតែងតែឡើងមកស៊ីនុយច្រើន!', rom: 'Pel phlieng, trey taengtae laeung mok si noy chraen!', en: 'Fish bite actively during a gentle rain!' },
      evening: { km: 'នៅលើស្ពានឈើពេលល្ងាច អាចចាប់អន្ទង់កម្របាន!', rom: 'Nov loe spean chhoe pel Ingeach, ach chab ontong kamro ban!', en: 'From the wooden pier at dusk, you may catch a rare eel!' },
      greet:   { km: 'ជម្រាបសួរ! ចង់សាកស្ទូចត្រីទេ?', rom: 'Choum reap sour! Chong sak stouch trey te?', en: 'Hello! Want to cast a line into the river?' }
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

  function pickKhmerVoice() {
    return voices.find(v => /km[-_]?kh/i.test(v.lang)) ||
           voices.find(v => /khmer|cambodia/i.test(v.name)) ||
           voices.find(v => /^km/i.test(v.lang)) ||
           null;
  }

  function getLine(npcId, state) {
    const set = PHRASES[npcId] || PHRASES.mira;
    const hr = (state.timeMin || 480) / 60;
    if (state.weather === 'rainy' || state.weather === 'storm') return set.rain;
    if (hr < 11.5) return set.morning;
    if (hr >= 17.5) return set.evening;
    return set.greet;
  }

  function playFallbackChime() {
    if (FS.Audio && FS.Audio.hello) FS.Audio.hello();
  }

  function speak(textKm, fallbackRate = 0.92) {
    if (muted || !textKm) return false;
    if (!('speechSynthesis' in window)) {
      playFallbackChime();
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(textKm);
      const kmVoice = pickKhmerVoice();
      if (kmVoice) {
        utter.voice = kmVoice;
        utter.lang = kmVoice.lang || 'km-KH';
        utter.rate = fallbackRate;
        utter.pitch = 1.02;
        window.speechSynthesis.speak(utter);
        return true;
      }
      // Graceful fallback if OS has no Khmer TTS voice installed
      playFallbackChime();
      return false;
    } catch {
      playFallbackChime();
      return false;
    }
  }

  function hasKhmerVoice() {
    refreshVoices();
    return Boolean(pickKhmerVoice());
  }

  return {
    getLine, speak, hasKhmerVoice,
    setMuted: (m) => { muted = Boolean(m); },
    isMuted: () => muted
  };
})();
