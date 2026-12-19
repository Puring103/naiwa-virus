// Authentic Naiwa Media Manager & Scene-Adaptive Visual Blending Engine (v1.3)
// Supports:
// - Real original transparent Naiwa cutouts & 24-frame 3D belly-laugh animation
// - Black-and-White (黑白版) / Charcoal Ink / Dark Noir monochrome variants
// - Deep scene-photo compositing (blending Naiwa directly into the original cover photo!)
// - Background-harmonized duotone, ambient light matching, and CSS blend modes

window.NaiwaAssets = (function () {
  function resolveUrl(relPath) {
    if (window.__NAILONG_ASSET_BASE__) {
      return window.__NAILONG_ASSET_BASE__.replace(/\/$/, '') + '/' + relPath;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
      try {
        return chrome.runtime.getURL(relPath);
      } catch (_) {}
    }
    return '../' + relPath;
  }

  const IMAGE_PATHS = {
    stareFull: 'assets/images/naiwa-stare-cutout.png',
    headStare: 'assets/images/naiwa-head-cutout.png',
    peekHead: 'assets/images/naiwa-peek-cutout.png',
    standing: 'assets/images/naiwa-standing.webp',
    laughStill: 'assets/images/naiwa-icon.png'
  };

  const LAUGH_FRAME_PATHS = Array.from({ length: 24 }, (_, i) =>
    `assets/laugh-frames/laugh_${String(i + 1).padStart(2, '0')}.webp`
  );

  const AUDIO_PATHS = [
    'assets/audio/naiwa-main.mp3'
  ];

  const imageCache = new Map();

  function loadImage(url) {
    if (imageCache.has(url)) return imageCache.get(url);
    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = url;
    });
    imageCache.set(url, promise);
    return promise;
  }

  let framesPreloaded = false;
  function preloadLaughFrames() {
    if (framesPreloaded) return;
    framesPreloaded = true;
    for (const rel of LAUGH_FRAME_PATHS) {
      const img = new Image();
      img.src = resolveUrl(rel);
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function parseColor(colorStr) {
    if (!colorStr || colorStr === 'transparent' || colorStr === 'rgba(0, 0, 0, 0)') {
      return null;
    }
    const rgbaMatch = colorStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (rgbaMatch) {
      const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
      if (a < 0.08) return null;
      return {
        r: Math.round(parseFloat(rgbaMatch[1])),
        g: Math.round(parseFloat(rgbaMatch[2])),
        b: Math.round(parseFloat(rgbaMatch[3])),
        a
      };
    }
    const hexMatch = colorStr.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hexMatch) {
      let hex = hexMatch[1];
      if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: 1
      };
    }
    return null;
  }

  function rgbToHex({ r, g, b }) {
    const toHex = n => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function mixRgb(c1, c2, t) {
    return {
      r: c1.r + (c2.r - c1.r) * t,
      g: c1.g + (c2.g - c1.g) * t,
      b: c1.b + (c2.b - c1.b) * t,
      a: 1
    };
  }

  function relativeLuminance({ r, g, b }) {
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  function colorSaturation({ r, g, b }) {
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    if (mx === 0) return 0;
    return (mx - mn) / mx;
  }

  function shiftLuminance(rgb, delta) {
    return {
      r: clamp(rgb.r + delta, 0, 255),
      g: clamp(rgb.g + delta, 0, 255),
      b: clamp(rgb.b + delta, 0, 255),
      a: 1
    };
  }

  /**
   * Samples average color, luminance, and saturation from a same-origin/CORS-friendly <img>.
   */
  function analyzeImageScene(img) {
    try {
      if (!img || !img.complete || img.naturalWidth === 0) return null;
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, b = 0, satSum = 0, count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const pr = data[i], pg = data[i + 1], pb = data[i + 2];
        r += pr; g += pg; b += pb;
        const mx = Math.max(pr, pg, pb), mn = Math.min(pr, pg, pb);
        satSum += mx > 0 ? (mx - mn) / mx : 0;
        count++;
      }
      if (count === 0) return null;
      const avgRgb = { r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count), a: 1 };
      return {
        avgRgb,
        colorCss: `rgb(${avgRgb.r}, ${avgRgb.g}, ${avgRgb.b})`,
        luminance: relativeLuminance(avgRgb),
        saturation: satSum / count,
        canDrawToCanvas: true
      };
    } catch (_) {
      return null;
    }
  }

  /**
   * Computes deep scene-blending visual profile (including Black-and-White / Monochrome mode).
   * toneStyle: 'auto' | 'bw' | 'scene' | 'vivid'
   */
  function computeAdaptiveVisuals(context = {}) {
    const bgRgb = parseColor(context.bgColor) || { r: 244, g: 246, b: 250, a: 1 };
    const accentRgb = parseColor(context.accentColor) || bgRgb;
    const isDark = relativeLuminance(bgRgb) < 0.46;
    const bgSat = colorSaturation(accentRgb);
    const level = context.camouflageLevel || 'adaptive'; // 'subtle' | 'adaptive' | 'vivid'

    // Decide whether this instance should be Black-and-White (黑白版).
    // Keep COLORFUL classic yellow/green-eyed Naiwa the clear majority (~80%+),
    // and reserve B&W strictly for intentional stealth/hiding moments!
    let isMonochrome = false;
    if (context.toneStyle === 'bw') {
      isMonochrome = true;
    } else if (context.toneStyle !== 'vivid') {
      const bwChance = level === 'subtle' ? 0.18 : level === 'adaptive' ? 0.10 : 0.04;
      isMonochrome = (context.preferStealthBw === true) || (bgSat < 0.06 && Math.random() < bwChance + 0.06) || Math.random() < bwChance;
    }

    const gradStart = rgbToHex(mixRgb(bgRgb, accentRgb, 0.28));
    const gradEnd = rgbToHex(shiftLuminance(mixRgb(bgRgb, accentRgb, 0.48), isDark ? 20 : -22));

    let filter = 'none';
    let blendMode = 'normal';
    let opacity = 1;

    if (isMonochrome) {
      // Authentic Black-and-White (黑白版) tuned separately for light paper vs dark mode!
      if (isDark) {
        filter = level === 'subtle'
          ? 'grayscale(100%) brightness(0.62) contrast(1.18)'
          : 'grayscale(100%) brightness(0.76) contrast(1.16)';
        blendMode = level === 'subtle' ? 'luminosity' : 'normal';
        opacity = level === 'subtle' ? 0.82 : 0.94;
      } else {
        filter = level === 'subtle'
          ? 'grayscale(100%) brightness(1.06) contrast(1.12)'
          : 'grayscale(100%) brightness(1.02) contrast(1.18)';
        blendMode = 'multiply';
        opacity = level === 'subtle' ? 0.78 : 0.92;
      }
    } else if (level === 'subtle') {
      filter = isDark
        ? 'brightness(0.70) contrast(1.06) saturate(0.64)'
        : 'brightness(0.95) contrast(0.94) saturate(0.62)';
      blendMode = isDark ? 'normal' : 'multiply';
      opacity = 0.86;
    } else if (level === 'adaptive') {
      filter = isDark
        ? 'brightness(0.82) contrast(1.06) saturate(0.84)'
        : 'brightness(0.98) contrast(1.02) saturate(0.88)';
      opacity = 0.96;
    } else {
      filter = isDark ? 'brightness(0.92) contrast(1.04)' : 'none';
    }

    return {
      isDark,
      isMonochrome,
      bgRgb,
      accentRgb,
      gradStart,
      gradEnd,
      gradientCss: `linear-gradient(135deg, ${gradStart}, ${gradEnd})`,
      filter,
      blendMode,
      opacity,
      tintRgba: `rgba(${Math.round(accentRgb.r)}, ${Math.round(accentRgb.g)}, ${Math.round(accentRgb.b)}, ${
        isMonochrome ? (isDark ? 0.18 : 0.08) : (level === 'subtle' ? 0.28 : level === 'adaptive' ? 0.14 : 0)
      })`
    };
  }

  function getImageUrl(key) {
    return resolveUrl(IMAGE_PATHS[key] || IMAGE_PATHS.stareFull);
  }

  function getLaughFrameUrls() {
    return LAUGH_FRAME_PATHS.map(resolveUrl);
  }

  function getAudioUrls() {
    return AUDIO_PATHS.map(resolveUrl);
  }

  /**
   * Composites Naiwa deeply into a cover/avatar box:
   * - If sourceImg is canvas-readable AND sceneEmbed is enabled, composites Naiwa DIRECTLY INTO
   *   the actual original cover photo (peeking from bottom/top/corner/side or standing inside the scene!)
   *   with matched lighting, ambient shadow, and optional B&W film blending!
   * - Otherwise blends onto a background-matched gradient (or falls back cleanly on file://).
   */
  async function buildAdaptiveCoverImage(context = {}) {
    const visuals = computeAdaptiveVisuals(context);
    const variant = context.variant || 'stareFull';
    const rawUrl = context.customUrl || getImageUrl(variant);
    const targetW = clamp(Math.round(context.width || 320), 96, 520);
    const targetH = clamp(Math.round(context.height || 220), 96, 440);
    const sceneEmbed = Boolean(context.sceneEmbed && context.sourceImg);

    try {
      const sprite = await loadImage(rawUrl);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no 2d ctx');

      let drewOriginalScene = false;
      if (sceneEmbed) {
        try {
          // Draw the ACTUAL original cover photo as the live scene background!
          const orig = context.sourceImg;
          const ow = orig.naturalWidth || targetW;
          const oh = orig.naturalHeight || targetH;
          const coverScale = Math.max(targetW / ow, targetH / oh);
          const cw = ow * coverScale;
          const ch = oh * coverScale;
          ctx.drawImage(orig, (targetW - cw) / 2, (targetH - ch) / 2, cw, ch);
          drewOriginalScene = true;
        } catch (_) {
          drewOriginalScene = false;
        }
      }

      if (!drewOriginalScene) {
        const grad = ctx.createLinearGradient(0, 0, targetW, targetH);
        grad.addColorStop(0, visuals.gradStart);
        grad.addColorStop(1, visuals.gradEnd);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, targetW, targetH);
      }

      // Draw Naiwa blended into the scene
      ctx.save();
      if (visuals.filter !== 'none') ctx.filter = visuals.filter;
      ctx.globalAlpha = visuals.opacity;
      if (drewOriginalScene && visuals.isMonochrome && !visuals.isDark) {
        ctx.globalCompositeOperation = 'multiply';
      }

      const sw = sprite.naturalWidth || 200;
      const sh = sprite.naturalHeight || 200;

      if (drewOriginalScene) {
        // Embed Naiwa subtly into a corner/edge of the real cover photo!
        const placements = ['bottom-right', 'bottom-left', 'bottom-center', 'top-right', 'side-right'];
        const place = context.scenePlacement || placements[Math.floor(Math.random() * placements.length)];

        if (place === 'top-right') {
          const scale = Math.min((targetW * 0.42) / sw, (targetH * 0.48) / sh);
          const dw = sw * scale, dh = sh * scale;
          ctx.translate(targetW - dw * 0.65, dh * 0.42);
          ctx.rotate(Math.PI);
          ctx.drawImage(sprite, -dw / 2, -dh / 2, dw, dh);
        } else if (place === 'side-right') {
          const scale = Math.min((targetW * 0.44) / sw, (targetH * 0.56) / sh);
          const dw = sw * scale, dh = sh * scale;
          ctx.translate(targetW - dh * 0.44, targetH * 0.54);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(sprite, -dw / 2, -dh / 2, dw, dh);
        } else {
          const scale = Math.min((targetW * 0.52) / sw, (targetH * 0.68) / sh);
          const dw = sw * scale, dh = sh * scale;
          const dx = place === 'bottom-left'
            ? targetW * 0.04
            : place === 'bottom-right'
              ? targetW - dw - targetW * 0.04
              : (targetW - dw) / 2;
          const dy = targetH - dh + Math.round(dh * 0.06);
          ctx.drawImage(sprite, dx, dy, dw, dh);
        }
      } else if (variant === 'headStare') {
        const scale = Math.max(targetW / sw, targetH / sh) * 1.03;
        const dw = sw * scale, dh = sh * scale;
        ctx.drawImage(sprite, (targetW - dw) / 2, (targetH - dh) * 0.30, dw, dh);
      } else if (variant === 'peekHead') {
        const scale = Math.min((targetW * 0.72) / sw, (targetH * 0.66) / sh);
        const dw = sw * scale, dh = sh * scale;
        ctx.drawImage(sprite, (targetW - dw) / 2, targetH - dh + Math.round(dh * 0.06), dw, dh);
      } else {
        const scale = Math.min((targetW * 0.88) / sw, (targetH * 0.92) / sh);
        const dw = sw * scale, dh = sh * scale;
        ctx.drawImage(sprite, (targetW - dw) / 2, targetH - dh, dw, dh);
      }

      ctx.restore();

      // Subtle ambient color harmony glaze (only when not embedding onto an untouched original photo)
      if (!drewOriginalScene && context.camouflageLevel !== 'vivid') {
        ctx.fillStyle = visuals.tintRgba;
        ctx.fillRect(0, 0, targetW, targetH);
      }

      return {
        src: canvas.toDataURL('image/png'),
        fallbackCss: null,
        visuals,
        drewOriginalScene
      };
    } catch (_) {
      return {
        src: rawUrl,
        fallbackCss: {
          background: visuals.gradientCss,
          filter: visuals.filter,
          mixBlendMode: visuals.blendMode,
          opacity: String(visuals.opacity),
          objectFit: variant === 'headStare' ? 'cover' : 'contain',
          objectPosition: variant === 'peekHead' ? 'center bottom' : 'center'
        },
        visuals,
        drewOriginalScene: false
      };
    }
  }

  return {
    resolveUrl,
    parseColor,
    relativeLuminance,
    colorSaturation,
    analyzeImageScene,
    computeAdaptiveVisuals,
    getImageUrl,
    getLaughFrameUrls,
    getAudioUrls,
    preloadLaughFrames,
    buildAdaptiveCoverImage
  };
})();

window.NailongAssets = window.NaiwaAssets;
