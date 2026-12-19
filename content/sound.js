// Original Naiwa Laugh Audio Player (v1.4 - gentler default volume + configurable gain)
window.NailongSound = (function () {
  let currentAudio = null;
  let fadeTimer = null;

  function stopCurrent() {
    if (fadeTimer) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch (_) {}
      currentAudio = null;
    }
  }

  /**
   * Plays an authentic Naiwa laugh MP3 (or custom audio data URL) at a comfortable, softer volume.
   */
  function playLaugh(customAudioDataUrl, maxDurationMs = 2600, volume = 0.30) {
    stopCurrent();

    let src = customAudioDataUrl;
    if (!src && window.NaiwaAssets) {
      const clips = window.NaiwaAssets.getAudioUrls();
      src = clips[0];
    }
    if (!src) return;

    const safeVol = Math.max(0.04, Math.min(1, Number(volume) || 0.30));

    try {
      const audio = new Audio(src);
      audio.volume = safeVol;
      currentAudio = audio;

      audio.play().catch(() => {});

      if (maxDurationMs && maxDurationMs > 420) {
        const fadeStart = maxDurationMs - 380;
        setTimeout(() => {
          if (currentAudio !== audio) return;
          const steps = 10;
          const stepVol = audio.volume / steps;
          fadeTimer = setInterval(() => {
            if (currentAudio !== audio) {
              clearInterval(fadeTimer);
              fadeTimer = null;
              return;
            }
            const nextVol = audio.volume - stepVol;
            if (nextVol <= 0.01) {
              stopCurrent();
            } else {
              audio.volume = nextVol;
            }
          }, 38);
        }, fadeStart);
      }
    } catch (_) {}
  }

  return {
    playLaugh,
    stop: stopCurrent
  };
})();
