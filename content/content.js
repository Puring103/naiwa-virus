// Naiwa Hide & Seek - Core Content Script Engine (v1.4)
// 11 Rich Hiding Channels (Logo, Title, Video Cover, Page BG Lurk, Avatar, Cover, CSS BG,
// ASCII Art, Inline Text, Text Watermark, Multi-Directional Peeks), deeper stealth camouflage,
// softer original laugh audio, and infinite auto-respawn when one is caught!

(function () {
  if (window.__NAILONG_HIDE_AND_SEEK_INIT__) return;
  window.__NAILONG_HIDE_AND_SEEK_INIT__ = true;

  const DEFAULT_SETTINGS = {
    enabled: true,
    mode: 'mixed', // 'mixed' | 'image' | 'text' | 'peek'
    targetCount: 1, // Starts with 1 sneaky Naiwa; clicking it begins the escalating game!
    gameMode: true, // Each click spawns more (+1 per catch) until the whole screen is filled!
    autoRespawn: true, // Automatically hide fresh ones after catching!
    streamSpawn: true, // Automatically add fresh Naiwas as infinite-scroll / streaming feeds load!
    camouflageLevel: 'adaptive', // Mostly colorful Naiwas, subtle B&W only for stealth spots
    toneStyle: 'auto', // 'auto' | 'bw' | 'vivid'
    soundEnabled: true,
    volume: 0.30, // Gentle, comfortable volume
    customIdleImage: '',
    customLaughImage: '',
    customLaughAudio: '',
    caughtCount: 0,
    disabledHosts: []
  };

  let settings = { ...DEFAULT_SETTINGS };
  const activeRecords = new Map();
  const recentCooldown = new Set();
  const respawnTimers = new Set();
  let activeLaughSession = null;
  const lastClickedPoints = [];
  let userClearedCurrentPage = false;

  // Gamification state: starts with 1 sneaky Naiwa -> clicking triggers rapid fission (1->2, then escalating up to 110!)
  let gameStarted = false;
  let gameWaveCount = 0;
  let gameTargetActive = 1;
  let swarmComplete = false;
  const MAX_DOM_REPLACE_CAP = 110;

  // Streaming / Infinite-scroll state
  const MAX_ACTIVE_ON_PAGE = 110;
  let streamObserver = null;
  let streamDebounceTimer = null;
  let scrollDebounceTimer = null;
  let lastScrollSpawnY = 0;
  let pendingNewNodes = 0;
  let lastHref = window.location.href;

  const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const hasChromeRuntime = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage;

  async function loadSettings() {
    if (!hasChromeStorage) {
      return { ...DEFAULT_SETTINGS, ...(window.__NAILONG_DEMO_SETTINGS__ || {}) };
    }
    const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
    return { ...DEFAULT_SETTINGS, ...stored };
  }

  async function incrementCaughtCount() {
    settings.caughtCount = (Number(settings.caughtCount) || 0) + 1;
    if (hasChromeStorage) {
      try { await chrome.storage.local.set({ caughtCount: settings.caughtCount }); } catch (_) {}
    }
  }

  function updateBadge() {
    if (hasChromeRuntime) {
      try {
        chrome.runtime.sendMessage({
          type: 'NAILONG_UPDATE_BADGE',
          hiddenCount: activeRecords.size
        });
      } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent('nailong:state-changed', {
      detail: {
        hiddenCount: activeRecords.size,
        caughtCount: settings.caughtCount,
        channels: Array.from(activeRecords.values()).map(r => r.channel)
      }
    }));
  }

  function clearRespawnTimers() {
    for (const id of respawnTimers) clearTimeout(id);
    respawnTimers.clear();
  }

  function addCooldown(el) {
    if (!el || el.nodeType !== 1) return;
    recentCooldown.add(el);
    setTimeout(() => recentCooldown.delete(el), 90000);
  }

  // =========================================================
  // Background & Scene Visual Helpers
  // =========================================================
  function getEffectiveBackgroundColor(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const style = window.getComputedStyle(cur);
      const parsed = window.NaiwaAssets.parseColor(style.backgroundColor);
      if (parsed && parsed.a > 0.15) return style.backgroundColor;
      cur = cur.parentElement;
    }
    return window.getComputedStyle(document.body).backgroundColor || '#ffffff';
  }

  function applyVisualStyle(imgEl, bgColor, extra = {}) {
    const visuals = window.NaiwaAssets.computeAdaptiveVisuals({
      bgColor,
      accentColor: extra.accentColor || bgColor,
      camouflageLevel: settings.camouflageLevel,
      toneStyle: extra.forceBw ? 'bw' : (extra.forceColor ? 'vivid' : settings.toneStyle),
      preferStealthBw: Boolean(extra.preferStealthBw)
    });
    if (visuals.filter && visuals.filter !== 'none') imgEl.style.filter = visuals.filter;
    if (visuals.blendMode && visuals.blendMode !== 'normal') imgEl.style.mixBlendMode = visuals.blendMode;
    if (visuals.opacity < 1) imgEl.style.opacity = String(visuals.opacity);
    return visuals;
  }

  // =========================================================
  // Channel 0: Unexpected UI Button / Nav Icon Swap ('button-swap')
  // (e.g. 关注 / 投稿 / 动态 / 热门 / 收藏 / 换一换 / 搜索 icon / 个人中心)
  // =========================================================
  function disguiseButtonIcon(el) {
    const bgColor = getEffectiveBackgroundColor(el.parentElement || el);
    const rect = el.getBoundingClientRect();
    const savedFragment = document.createDocumentFragment();
    while (el.firstChild) savedFragment.appendChild(el.firstChild);

    const origMinW = el.style.minWidth;
    const origDisplay = el.style.display;
    const origAlign = el.style.alignItems;
    const origJustify = el.style.justifyContent;

    const wrap = document.createElement('span');
    wrap.className = 'nl-btn-naiwa';
    wrap.setAttribute('data-nl-ui', 'true');
    wrap.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;pointer-events:auto;cursor:pointer;';

    const img = document.createElement('img');
    const iconH = Math.max(22, Math.min(40, Math.round(rect.height * 0.92)));
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl('headStare');
    img.alt = '';
    img.style.cssText = `height:${iconH}px;width:${iconH}px;object-fit:contain;border-radius:6px;display:block;pointer-events:none;`;
    const visuals = applyVisualStyle(img, bgColor, { forceColor: true });
    wrap.appendChild(img);

    if (rect.width >= 36) el.style.minWidth = `${Math.round(rect.width)}px`;
    el.style.display = origDisplay || 'inline-flex';
    el.style.alignItems = 'center';
    el.style.justifyContent = 'center';
    el.appendChild(wrap);
    el.setAttribute('data-nl-disguised', 'button-swap');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(wrap);
    };
    el.addEventListener('click', onInteract, true);
    wrap.addEventListener('click', onInteract, true);

    activeRecords.set(wrap, {
      channel: 'button-swap',
      el: wrap,
      hostEl: el,
      focusEl: wrap,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        el.removeEventListener('click', onInteract, true);
        wrap.removeEventListener('click', onInteract, true);
        el.removeAttribute('data-nl-disguised');
        while (el.firstChild) el.removeChild(el.firstChild);
        el.appendChild(savedFragment);
        el.style.minWidth = origMinW;
        el.style.display = origDisplay;
        el.style.alignItems = origAlign;
        el.style.justifyContent = origJustify;
      }
    });
  }

  // =========================================================
  // Channel 1: Top Header / Navbar Brand Logo Swap ('logo-swap')
  // =========================================================
  function disguiseLogo(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'img') {
      disguiseImage(el, true, 'logo-swap');
      return;
    }

    // For inline <svg> logos: hide original <svg> and insert an exact-sized Naiwa <img>
    const rect = el.getBoundingClientRect();
    const bgColor = getEffectiveBackgroundColor(el.parentElement || el);
    const origDisplay = el.style.display;

    const fakeLogo = document.createElement('img');
    fakeLogo.className = 'nl-logo-swap';
    fakeLogo.setAttribute('data-nl-ui', 'true');
    fakeLogo.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl('headStare');
    fakeLogo.alt = '';
    fakeLogo.style.width = `${Math.max(22, Math.round(rect.width))}px`;
    fakeLogo.style.height = `${Math.max(20, Math.round(rect.height))}px`;
    const visuals = applyVisualStyle(fakeLogo, bgColor, {
      forceColor: settings.toneStyle !== 'bw'
    });

    el.style.display = 'none';
    el.parentNode.insertBefore(fakeLogo, el.nextSibling);

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(fakeLogo);
    };
    fakeLogo.addEventListener('click', onInteract, true);

    activeRecords.set(fakeLogo, {
      channel: 'logo-swap',
      el: fakeLogo,
      hostEl: el,
      focusEl: fakeLogo,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        fakeLogo.removeEventListener('click', onInteract, true);
        fakeLogo.remove();
        el.style.display = origDisplay;
      }
    });
  }

  // =========================================================
  // Channel 2: Headings & Titles ('title-swap')
  // =========================================================
  function disguiseTitle(el) {
    const bgColor = getEffectiveBackgroundColor(el);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let targetNode = null;
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if ((n.nodeValue || '').trim().length >= 3) {
        targetNode = n;
        break;
      }
    }
    if (!targetNode) return;

    const fullText = targetNode.nodeValue;
    const trimmed = fullText.trim();
    // Replace 1 character inside the title with a same-height stealth Naiwa head!
    const startOffset = fullText.indexOf(trimmed);
    const pickPos = startOffset + Math.max(1, Math.floor(trimmed.length * (0.25 + Math.random() * 0.5)));
    const beforeText = fullText.slice(0, pickPos);
    const afterText = fullText.slice(pickPos + 1);

    const token = document.createElement('span');
    token.className = 'nl-title-naiwa';
    token.setAttribute('data-nl-ui', 'true');

    const img = document.createElement('img');
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl('headStare');
    img.alt = '';
    const visuals = applyVisualStyle(img, bgColor, {
      forceBw: settings.toneStyle === 'bw' || Math.random() < 0.50
    });
    token.appendChild(img);

    const parent = targetNode.parentNode;
    const beforeNode = document.createTextNode(beforeText);
    const afterNode = document.createTextNode(afterText);
    parent.insertBefore(beforeNode, targetNode);
    parent.insertBefore(token, targetNode);
    parent.insertBefore(afterNode, targetNode);
    parent.removeChild(targetNode);

    el.setAttribute('data-nl-disguised', 'title-swap');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(token);
    };
    token.addEventListener('click', onInteract, true);

    activeRecords.set(token, {
      channel: 'title-swap',
      el: token,
      hostEl: el,
      focusEl: token,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        token.removeEventListener('click', onInteract, true);
        if (token.parentNode) {
          const restored = document.createTextNode(fullText);
          token.parentNode.insertBefore(restored, beforeNode);
          if (beforeNode.parentNode) beforeNode.remove();
          if (afterNode.parentNode) afterNode.remove();
          token.remove();
        }
        el.removeAttribute('data-nl-disguised');
      }
    });
  }

  // =========================================================
  // Channel 3: Video & Video Cover Replacement ('video-cover')
  // =========================================================
  function disguiseVideo(el, isVideoTag) {
    if (!isVideoTag) {
      // Video card thumbnail <img> -> deep scene-embedded or dark-blended Naiwa cover!
      disguiseImage(el, false, 'video-cover');
      return;
    }

    // Actual HTML5 <video> element -> mount a seamless clickable video-poster overlay over its box
    const host = el.parentElement;
    if (!host) return;
    const origPos = host.style.position;
    let changedPos = false;
    if (window.getComputedStyle(host).position === 'static') {
      host.style.position = 'relative';
      changedPos = true;
    }

    const bgColor = getEffectiveBackgroundColor(host);
    const overlay = document.createElement('div');
    overlay.className = 'nl-video-overlay';
    overlay.setAttribute('data-nl-ui', 'true');
    overlay.style.left = `${el.offsetLeft}px`;
    overlay.style.top = `${el.offsetTop}px`;
    overlay.style.width = `${el.offsetWidth}px`;
    overlay.style.height = `${el.offsetHeight}px`;
    overlay.style.borderRadius = window.getComputedStyle(el).borderRadius || '0px';

    const img = document.createElement('img');
    img.className = 'nl-video-overlay-img';
    const variant = Math.random() < 0.55 ? 'stareFull' : 'standing';
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl(variant);
    img.alt = '';
    const visuals = applyVisualStyle(img, '#141820', {
      preferStealthBw: Math.random() < 0.12
    });
    overlay.appendChild(img);
    host.appendChild(overlay);

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(overlay);
    };
    overlay.addEventListener('click', onInteract, true);

    activeRecords.set(overlay, {
      channel: 'video-cover',
      el: overlay,
      hostEl: el,
      focusEl: overlay,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        overlay.removeEventListener('click', onInteract, true);
        overlay.remove();
        if (changedPos) host.style.position = origPos;
      }
    });
  }

  // =========================================================
  // Channel 4: Deep Section / Page Background Lurk ('page-bg-lurk')
  // =========================================================
  function disguisePageBgLurk(container) {
    const bgColor = getEffectiveBackgroundColor(container);
    const origPos = container.style.position;
    const origOverflow = container.style.overflow;
    let changedPos = false;
    let changedOverflow = false;
    const cs = window.getComputedStyle(container);
    if (cs.position === 'static') {
      container.style.position = 'relative';
      changedPos = true;
    }
    if (cs.overflow !== 'hidden' && cs.overflow !== 'clip') {
      container.style.overflow = 'hidden';
      changedOverflow = true;
    }

    const lurk = document.createElement('div');
    const spots = ['spot-br', 'spot-bl', 'spot-tr', 'spot-mid-r'];
    const spot = spots[Math.floor(Math.random() * spots.length)];
    lurk.className = `nl-bg-lurk ${spot}`;
    lurk.setAttribute('data-nl-ui', 'true');

    const img = document.createElement('img');
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl(Math.random() < 0.65 ? 'stareFull' : 'standing');
    img.alt = '';
    const visuals = applyVisualStyle(img, bgColor, {
      preferStealthBw: true
    });
    // Ultra-deep background blend: almost like a faint watermark baked into the page wallpaper!
    const baseOp = settings.camouflageLevel === 'subtle' ? 0.12 : settings.camouflageLevel === 'adaptive' ? 0.17 : 0.28;
    lurk.style.opacity = String(baseOp);
    lurk.appendChild(img);

    container.appendChild(lurk);

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(lurk);
    };
    lurk.addEventListener('click', onInteract, true);

    activeRecords.set(lurk, {
      channel: 'page-bg-lurk',
      el: lurk,
      hostEl: container,
      focusEl: lurk,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        lurk.removeEventListener('click', onInteract, true);
        lurk.remove();
        if (changedPos) container.style.position = origPos;
        if (changedOverflow) container.style.overflow = origOverflow;
      }
    });
  }

  // =========================================================
  // Channel 5 & 6: Image Disguise (Avatar / Logo / Cover / Video Thumbnail)
  // =========================================================
  function disguiseImage(img, isAvatar, channelOverride = null) {
    const channel = channelOverride || (isAvatar ? 'avatar' : 'cover-img');
    const bgColor = getEffectiveBackgroundColor(img.parentElement || img);
    const sceneInfo = window.NaiwaAssets.analyzeImageScene(img);
    const rect = img.getBoundingClientRect();

    // Embed directly into the real cover/video photo whenever readable for deep scene integration!
    const sceneEmbed = !isAvatar && Boolean(sceneInfo && sceneInfo.canDrawToCanvas) && Math.random() < 0.78;
    const coverVariants = sceneEmbed
      ? ['peekHead', 'stareFull', 'standing']
      : ['stareFull', 'standing', 'headStare', 'peekHead'];
    const variant = isAvatar ? 'headStare' : coverVariants[Math.floor(Math.random() * coverVariants.length)];

    const autoTone = (sceneInfo && sceneInfo.saturation < 0.14 && settings.toneStyle === 'auto')
      ? 'bw'
      : settings.toneStyle;

    const originalSrc = img.getAttribute('src');
    const originalSrcset = img.getAttribute('srcset');
    const originalBg = img.style.background;
    const originalFilter = img.style.filter;
    const originalBlend = img.style.mixBlendMode;
    const originalOpacity = img.style.opacity;
    const originalObjectFit = img.style.objectFit;
    const originalObjectPos = img.style.objectPosition;
    const pictureSources = [];

    if (img.parentElement && img.parentElement.tagName === 'PICTURE') {
      for (const s of img.parentElement.querySelectorAll('source')) {
        pictureSources.push({ el: s, srcset: s.getAttribute('srcset') });
        s.removeAttribute('srcset');
      }
    }

    img.classList.add('nl-disguised-img');
    img.setAttribute('data-nl-disguised', channel);

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(img);
    };
    img.addEventListener('click', onInteract, true);

    let cancelled = false;
    let isMonochrome = false;

    activeRecords.set(img, {
      channel,
      el: img,
      focusEl: img,
      get isMonochrome() { return isMonochrome; },
      restore: () => {
        cancelled = true;
        img.removeEventListener('click', onInteract, true);
        img.classList.remove('nl-disguised-img');
        img.removeAttribute('data-nl-disguised');
        if (originalSrc !== null) img.setAttribute('src', originalSrc);
        else img.removeAttribute('src');
        if (originalSrcset !== null) img.setAttribute('srcset', originalSrcset);
        img.style.background = originalBg;
        img.style.filter = originalFilter;
        img.style.mixBlendMode = originalBlend;
        img.style.opacity = originalOpacity;
        img.style.objectFit = originalObjectFit;
        img.style.objectPosition = originalObjectPos;
        for (const item of pictureSources) {
          if (item.srcset !== null) item.el.setAttribute('srcset', item.srcset);
        }
        img.classList.add('nl-restored-flash');
        setTimeout(() => img.classList.remove('nl-restored-flash'), 420);
      }
    });

    window.NaiwaAssets.buildAdaptiveCoverImage({
      bgColor,
      accentColor: (sceneInfo && sceneInfo.colorCss) || bgColor,
      variant,
      sourceImg: sceneEmbed ? img : null,
      sceneEmbed,
      customUrl: settings.customIdleImage || '',
      camouflageLevel: settings.camouflageLevel,
      toneStyle: autoTone,
      width: Math.max(96, rect.width),
      height: Math.max(96, rect.height)
    }).then((result) => {
      if (cancelled || !activeRecords.has(img)) return;
      isMonochrome = Boolean(result.visuals && result.visuals.isMonochrome);
      img.removeAttribute('srcset');
      img.src = result.src;
      if (result.fallbackCss) {
        img.style.background = result.fallbackCss.background;
        img.style.filter = result.fallbackCss.filter;
        img.style.mixBlendMode = result.fallbackCss.mixBlendMode || '';
        img.style.opacity = result.fallbackCss.opacity || '';
        img.style.objectFit = result.fallbackCss.objectFit;
        img.style.objectPosition = result.fallbackCss.objectPosition;
      }
    });
  }

  // =========================================================
  // Channel 7: CSS background-image Cover Disguise
  // =========================================================
  function disguiseBackgroundCover(el) {
    const bgColor = getEffectiveBackgroundColor(el.parentElement || el);
    const rect = el.getBoundingClientRect();
    const origBgImage = el.style.backgroundImage;
    const origBgSize = el.style.backgroundSize;
    const origBgPos = el.style.backgroundPosition;
    const origBgRepeat = el.style.backgroundRepeat;
    const origFilter = el.style.filter;

    const variant = ['stareFull', 'headStare', 'standing', 'peekHead'][Math.floor(Math.random() * 4)];

    el.classList.add('nl-disguised-bg');
    el.setAttribute('data-nl-disguised', 'cover-bg');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(el);
    };
    el.addEventListener('click', onInteract, true);

    let cancelled = false;
    let isMonochrome = false;

    activeRecords.set(el, {
      channel: 'cover-bg',
      el,
      focusEl: el,
      get isMonochrome() { return isMonochrome; },
      restore: () => {
        cancelled = true;
        el.removeEventListener('click', onInteract, true);
        el.classList.remove('nl-disguised-bg');
        el.removeAttribute('data-nl-disguised');
        el.style.backgroundImage = origBgImage;
        el.style.backgroundSize = origBgSize;
        el.style.backgroundPosition = origBgPos;
        el.style.backgroundRepeat = origBgRepeat;
        el.style.filter = origFilter;
        el.classList.add('nl-restored-flash');
        setTimeout(() => el.classList.remove('nl-restored-flash'), 420);
      }
    });

    window.NaiwaAssets.buildAdaptiveCoverImage({
      bgColor,
      accentColor: bgColor,
      variant,
      customUrl: settings.customIdleImage || '',
      camouflageLevel: settings.camouflageLevel,
      toneStyle: settings.toneStyle,
      width: Math.max(140, rect.width),
      height: Math.max(120, rect.height)
    }).then((result) => {
      if (cancelled || !activeRecords.has(el)) return;
      isMonochrome = Boolean(result.visuals && result.visuals.isMonochrome);
      if (result.fallbackCss) {
        el.style.backgroundImage = `url("${result.src}"), ${result.fallbackCss.background}`;
        el.style.backgroundSize = `${result.fallbackCss.objectFit === 'cover' ? 'cover' : 'contain'}, cover`;
        el.style.backgroundPosition = `${result.fallbackCss.objectPosition}, center`;
        el.style.backgroundRepeat = 'no-repeat';
        el.style.filter = result.fallbackCss.filter;
      } else {
        el.style.backgroundImage = `url("${result.src}")`;
        el.style.backgroundSize = 'cover';
        el.style.backgroundPosition = 'center';
        el.style.backgroundRepeat = 'no-repeat';
      }
    });
  }

  // =========================================================
  // Channels 8, 9, 10: Text Art, Inline Text Cameo, Text Watermark
  // =========================================================
  function disguiseTextAscii(el) {
    const computed = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const rawText = el.textContent || '';

    const savedFragment = document.createDocumentFragment();
    while (el.firstChild) savedFragment.appendChild(el.firstChild);

    const artNode = window.NailongAsciiArt.createCharacterArtElement(rawText, {
      width: rect.width,
      height: rect.height,
      fontSize: parseFloat(computed.fontSize) || 14,
      color: computed.color,
      fontFamily: computed.fontFamily,
      camouflageLevel: settings.camouflageLevel,
      toneStyle: settings.toneStyle
    });

    el.appendChild(artNode);
    el.classList.add('nl-disguised-text');
    el.setAttribute('data-nl-disguised', 'ascii');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(el);
    };
    el.addEventListener('click', onInteract, true);

    activeRecords.set(el, {
      channel: 'ascii',
      el,
      focusEl: el,
      isMonochrome: settings.toneStyle === 'bw',
      restore: () => {
        el.removeEventListener('click', onInteract, true);
        el.classList.remove('nl-disguised-text');
        el.removeAttribute('data-nl-disguised');
        while (el.firstChild) el.removeChild(el.firstChild);
        el.appendChild(savedFragment);
        el.classList.add('nl-restored-flash');
        setTimeout(() => el.classList.remove('nl-restored-flash'), 420);
      }
    });
  }

  function disguiseInlineText(el) {
    const bgColor = getEffectiveBackgroundColor(el);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let targetTextNode = null;
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if ((n.nodeValue || '').trim().length >= 16) {
        targetTextNode = n;
        break;
      }
    }
    if (!targetTextNode) {
      disguiseTextWatermark(el);
      return;
    }

    const fullText = targetTextNode.nodeValue;
    const mid = Math.floor(fullText.length * (0.32 + Math.random() * 0.38));
    let splitIdx = mid;
    const punctMatch = fullText.slice(Math.max(4, mid - 12), Math.min(fullText.length - 4, mid + 14)).search(/[，。、；！？,.!?\s]/);
    if (punctMatch !== -1) splitIdx = Math.max(4, mid - 12) + punctMatch + 1;

    const beforeText = fullText.slice(0, splitIdx);
    const afterText = fullText.slice(splitIdx);

    const token = document.createElement('span');
    token.className = 'nl-inline-naiwa';
    token.setAttribute('data-nl-ui', 'true');

    const img = document.createElement('img');
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl(Math.random() < 0.7 ? 'headStare' : 'stareFull');
    img.alt = '';
    const visuals = applyVisualStyle(img, bgColor, {
      forceBw: settings.toneStyle === 'bw' || Math.random() < 0.50
    });
    token.appendChild(img);

    const parent = targetTextNode.parentNode;
    const beforeNode = document.createTextNode(beforeText);
    const afterNode = document.createTextNode(afterText);
    parent.insertBefore(beforeNode, targetTextNode);
    parent.insertBefore(token, targetTextNode);
    parent.insertBefore(afterNode, targetTextNode);
    parent.removeChild(targetTextNode);

    el.setAttribute('data-nl-disguised', 'inline-text');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(token);
    };
    token.addEventListener('click', onInteract, true);

    activeRecords.set(token, {
      channel: 'inline-text',
      el: token,
      hostEl: el,
      focusEl: token,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        token.removeEventListener('click', onInteract, true);
        if (token.parentNode) {
          const restored = document.createTextNode(fullText);
          token.parentNode.insertBefore(restored, beforeNode);
          if (beforeNode.parentNode) beforeNode.remove();
          if (afterNode.parentNode) afterNode.remove();
          token.remove();
        }
        el.removeAttribute('data-nl-disguised');
      }
    });
  }

  function disguiseTextWatermark(el) {
    const bgColor = getEffectiveBackgroundColor(el);
    const origPos = el.style.position;
    const origOverflow = el.style.overflow;
    let changedPos = false;
    let changedOverflow = false;
    const cs = window.getComputedStyle(el);
    if (cs.position === 'static') {
      el.style.position = 'relative';
      changedPos = true;
    }
    if (cs.overflow !== 'hidden' && cs.overflow !== 'clip') {
      el.style.overflow = 'hidden';
      changedOverflow = true;
    }

    const mark = document.createElement('div');
    mark.className = 'nl-text-watermark';
    mark.setAttribute('data-nl-ui', 'true');

    const img = document.createElement('img');
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl(Math.random() < 0.6 ? 'stareFull' : 'headStare');
    img.alt = '';
    const visuals = applyVisualStyle(img, bgColor, {
      preferStealthBw: true
    });
    mark.style.opacity = settings.camouflageLevel === 'subtle' ? '0.15' : '0.22';
    mark.appendChild(img);

    el.appendChild(mark);
    el.setAttribute('data-nl-disguised', 'text-watermark');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(mark);
    };
    mark.addEventListener('click', onInteract, true);

    activeRecords.set(mark, {
      channel: 'text-watermark',
      el: mark,
      hostEl: el,
      focusEl: mark,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        mark.removeEventListener('click', onInteract, true);
        mark.remove();
        el.removeAttribute('data-nl-disguised');
        if (changedPos) el.style.position = origPos;
        if (changedOverflow) el.style.overflow = origOverflow;
      }
    });
  }

  // =========================================================
  // Channels 11 & 12: Deep Multi-Directional Peeks & Rises
  // =========================================================
  function createPeekElement(bgColor, useFullBodyChance = 0.2) {
    const img = document.createElement('img');
    img.className = 'nl-peek-img';
    const spriteKey = Math.random() < useFullBodyChance ? 'stareFull' : 'peekHead';
    img.src = settings.customIdleImage || window.NaiwaAssets.getImageUrl(spriteKey);
    img.alt = '';
    const visuals = applyVisualStyle(img, bgColor);
    return { img, visuals };
  }

  function disguiseEdgePeek(container, direction = 'rise-bottom-right') {
    const bgColor = getEffectiveBackgroundColor(container);
    const origPos = container.style.position;
    const origOverflow = container.style.overflow;
    let changedPos = false;
    let changedOverflow = false;
    const cs = window.getComputedStyle(container);
    if (cs.position === 'static') {
      container.style.position = 'relative';
      changedPos = true;
    }
    // Strictly clip edge-peek inside its container so it never sticks outside covers/cards!
    if (cs.overflow !== 'hidden' && cs.overflow !== 'clip') {
      container.style.overflow = 'hidden';
      changedOverflow = true;
    }

    const peek = document.createElement('div');
    peek.className = `nl-edge-peek dir-${direction}`;
    peek.setAttribute('data-nl-ui', 'true');
    const { img, visuals } = createPeekElement(bgColor, direction.startsWith('rise-bottom') ? 0.28 : 0.08);
    peek.appendChild(img);

    container.appendChild(peek);
    container.setAttribute('data-nl-disguised', 'edge-peek');

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(peek);
    };
    peek.addEventListener('click', onInteract, true);

    activeRecords.set(peek, {
      channel: 'edge-peek',
      direction,
      el: peek,
      hostEl: container,
      focusEl: peek,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        peek.removeEventListener('click', onInteract, true);
        peek.remove();
        container.removeAttribute('data-nl-disguised');
        if (changedPos) container.style.position = origPos;
        if (changedOverflow) container.style.overflow = origOverflow;
      }
    });
  }

  function disguiseViewportPeek(direction = 'bottom-right') {
    const bgColor = getEffectiveBackgroundColor(document.body);
    const peek = document.createElement('div');
    peek.className = `nl-viewport-peek dir-${direction}`;
    peek.setAttribute('data-nl-ui', 'true');
    const { img, visuals } = createPeekElement(bgColor, direction.startsWith('bottom') ? 0.25 : 0.08);
    peek.appendChild(img);

    document.body.appendChild(peek);

    const onInteract = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      triggerCatch(peek);
    };
    peek.addEventListener('click', onInteract, true);

    activeRecords.set(peek, {
      channel: 'viewport-peek',
      direction,
      el: peek,
      focusEl: peek,
      isMonochrome: visuals.isMonochrome,
      restore: () => {
        peek.removeEventListener('click', onInteract, true);
        peek.remove();
      }
    });
  }

  // =========================================================
  // PURE 24-Frame Belly-Laugh + Escalating REAL DOM Replacement!
  // (No floating stickers — strictly replaces real buttons, logos, titles,
  //  covers, avatars, paragraphs, and card edges across the entire page!)
  // =========================================================
  function dismissActiveLaugh() {
    if (!activeLaughSession) return;
    const prev = activeLaughSession;
    activeLaughSession = null;
    try { prev.cancel(); } catch (_) {}
  }

  function scheduleRespawnOne() {
    if (!settings.enabled || !settings.autoRespawn || userClearedCurrentPage) return;
    const host = window.location.hostname || '';
    if ((settings.disabledHosts || []).includes(host)) return;

    const isGame = settings.gameMode !== false;
    const desiredNow = isGame
      ? Math.min(MAX_DOM_REPLACE_CAP, gameTargetActive)
      : Math.max(1, Number(settings.targetCount) || 3);

    const delay = isGame
      ? 140
      : (2200 + Math.floor(Math.random() * 1400));

    const tid = setTimeout(() => {
      respawnTimers.delete(tid);
      if (!settings.enabled || !settings.autoRespawn || userClearedCurrentPage) return;

      const deficit = desiredNow - activeRecords.size;
      if (deficit <= 0) return;

      const picks = window.NaiwaPlacement.selectTargets(
        settings,
        Array.from(activeRecords.values()),
        recentCooldown,
        deficit,
        {
          preferViewportOnly: isGame,
          allowTightPacking: isGame && (gameWaveCount >= 2 || desiredNow >= 4),
          avoidPoints: lastClickedPoints
        }
      );

      if (picks.length === 0 || activeRecords.size >= MAX_DOM_REPLACE_CAP) {
        swarmComplete = true;
        updateBadge();
        return;
      }

      // Snappy binary fission stagger so 1->2 (and later waves) pop visibly across fresh spots!
      const staggerMs = isGame ? (gameWaveCount >= 7 ? 55 : 95) : 320;
      picks.forEach((t, idx) => {
        if (idx === 0) {
          try { applyTarget(t); } catch (_) {}
          updateBadge();
          return;
        }
        const stid = setTimeout(() => {
          respawnTimers.delete(stid);
          if (!settings.enabled || !settings.autoRespawn || userClearedCurrentPage) return;
          if (activeRecords.size >= MAX_DOM_REPLACE_CAP) {
            swarmComplete = true;
            return;
          }
          try { applyTarget(t); } catch (_) {}
          updateBadge();
        }, idx * staggerMs);
        respawnTimers.add(stid);
      });
    }, delay);
    respawnTimers.add(tid);
  }

  function triggerCatch(keyEl) {
    const record = activeRecords.get(keyEl);
    if (!record || record.catching) return;
    record.catching = true;

    // Immediately close any previous laugh animation so it never interferes with the new one!
    dismissActiveLaugh();

    // Remember this spot on cooldown so auto-respawn picks a fresh new corner/element!
    addCooldown(record.el);
    if (record.hostEl) addCooldown(record.hostEl);

    const rect = keyEl.getBoundingClientRect();
    const size = Math.max(195, Math.min(275, Math.max(rect.width, rect.height) * 1.2));
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    // Remember recent clicked coordinates so newly fissioned Naiwas ALWAYS spawn somewhere else!
    lastClickedPoints.unshift({ x: cx, y: cy });
    if (lastClickedPoints.length > 8) lastClickedPoints.pop();

    const left = Math.max(12, Math.min(window.innerWidth - size - 12, cx - size / 2));
    const top = Math.max(12, Math.min(window.innerHeight - size - 12, cy - size / 2));

    const stage = document.createElement('div');
    stage.className = 'nl-laugh-stage';
    stage.setAttribute('data-nl-ui', 'true');
    stage.style.cssText = [
      'position:fixed',
      `left:${left}px`,
      `top:${top}px`,
      `width:${Math.max(220, size)}px`,
      `height:${Math.max(220, size)}px`,
      'z-index:2147483647',
      'pointer-events:none',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'opacity:1',
      'visibility:visible',
      'transform-origin:center center'
    ].join(';');

    const inner = document.createElement('div');
    inner.className = 'nl-laugh-inner';
    inner.style.cssText = 'position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 12px 24px rgba(0,0,0,0.28));';

    let frameTimer = null;

    if (settings.customLaughImage) {
      const customImg = document.createElement('img');
      customImg.className = 'nl-custom-laugh-img';
      customImg.src = settings.customLaughImage;
      customImg.alt = '';
      customImg.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;border-radius:14px;display:block;opacity:1;';
      if (record.isMonochrome) customImg.style.filter = 'grayscale(100%) contrast(1.12)';
      inner.appendChild(customImg);
    } else {
      const frames = window.NaiwaAssets.getLaughFrameUrls();
      const sprite = document.createElement('img');
      sprite.className = 'nl-laugh-sprite';
      sprite.src = frames[0];
      sprite.alt = '';
      sprite.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;opacity:1;visibility:visible;pointer-events:none;';
      if (record.isMonochrome) sprite.style.filter = 'grayscale(100%) contrast(1.14)';
      inner.appendChild(sprite);

      let frameIdx = 0;
      frameTimer = setInterval(() => {
        frameIdx = (frameIdx + 1) % frames.length;
        sprite.src = frames[frameIdx];
      }, 62);
    }

    stage.appendChild(inner);
    (document.documentElement || document.body).appendChild(stage);

    const laughDurationMs = 2350;

    if (settings.soundEnabled && window.NailongSound) {
      window.NailongSound.playLaugh(
        settings.customLaughAudio || '',
        laughDurationMs + 200,
        settings.volume !== undefined ? settings.volume : 0.30
      );
    }

    // Do NOT mutate/remove `keyEl` before the laugh finishes; keep stage always visible above everything
    activeRecords.delete(keyEl);

    // True click-driven binary fission -> exponential outbreak up to 110 real DOM elements!
    // Click 1-4: click 1, spawn 2 (net +1) -> Click 5-8: spawn 3 (net +2) -> Click 9+: spawn 5..8 (explodes!)
    if (settings.gameMode !== false) {
      gameStarted = true;
      gameWaveCount += 1;
      const netGain = gameWaveCount <= 4 ? 1 : (gameWaveCount <= 8 ? 2 : (gameWaveCount <= 12 ? 4 : 7));
      gameTargetActive = Math.min(MAX_DOM_REPLACE_CAP, Math.max(gameTargetActive + netGain, activeRecords.size + 1 + netGain));
    }

    incrementCaughtCount().then(updateBadge);

    let finished = false;
    let fadeOutTimer = null;
    let removeTimer = null;

    const session = {
      cancel: () => {
        if (finished) return;
        finished = true;
        if (frameTimer) {
          clearInterval(frameTimer);
          frameTimer = null;
        }
        if (fadeOutTimer) {
          clearTimeout(fadeOutTimer);
          fadeOutTimer = null;
        }
        if (removeTimer) {
          clearTimeout(removeTimer);
          removeTimer = null;
        }
        stage.remove();
        try { record.restore(); } catch (_) {}
      }
    };
    activeLaughSession = session;

    // Gently schedule the next wave of replacements while laughing
    if (settings.gameMode !== false) {
      scheduleRespawnOne();
    }

    fadeOutTimer = setTimeout(() => {
      if (finished) return;
      if (frameTimer) {
        clearInterval(frameTimer);
        frameTimer = null;
      }
      stage.style.transition = 'opacity 0.28s ease, transform 0.28s ease';
      stage.style.opacity = '0';
      stage.style.transform = 'scale(0.8)';
      try { record.restore(); } catch (_) {}
      if (settings.gameMode === false) {
        scheduleRespawnOne();
      }
    }, laughDurationMs);

    removeTimer = setTimeout(() => {
      if (finished) return;
      finished = true;
      if (activeLaughSession === session) activeLaughSession = null;
      stage.remove();
    }, laughDurationMs + 340);
  }

  // =========================================================
  // Lifecycle Controls & Guaranteed >= 1 Self-Healing
  // =========================================================
  function restoreAll(markCleared = false) {
    clearRespawnTimers();
    dismissActiveLaugh();
    if (window.NailongSound) {
      try { window.NailongSound.stop(); } catch (_) {}
    }
    for (const record of activeRecords.values()) {
      try { record.restore(); } catch (_) {}
    }
    activeRecords.clear();
    gameStarted = false;
    gameWaveCount = 0;
    gameTargetActive = Math.max(1, Number(settings.targetCount) || 1);
    swarmComplete = false;
    lastClickedPoints.length = 0;
    if (markCleared) userClearedCurrentPage = true;
    updateBadge();
  }

  function applyTarget(target) {
    if (target.channel === 'button-swap') disguiseButtonIcon(target.el);
    else if (target.channel === 'logo-swap') disguiseLogo(target.el);
    else if (target.channel === 'title-swap') disguiseTitle(target.el);
    else if (target.channel === 'video-cover') disguiseVideo(target.el, Boolean(target.isVideoTag));
    else if (target.channel === 'page-bg-lurk') disguisePageBgLurk(target.el);
    else if (target.channel === 'avatar') disguiseImage(target.el, true);
    else if (target.channel === 'cover-img') disguiseImage(target.el, false);
    else if (target.channel === 'cover-bg') disguiseBackgroundCover(target.el);
    else if (target.channel === 'ascii') disguiseTextAscii(target.el);
    else if (target.channel === 'inline-text') disguiseInlineText(target.el);
    else if (target.channel === 'text-watermark') disguiseTextWatermark(target.el);
    else if (target.channel === 'edge-peek') disguiseEdgePeek(target.el, target.direction);
    else if (target.channel === 'viewport-peek') disguiseViewportPeek(target.direction);
  }

  function hideNaiwas() {
    const host = window.location.hostname || '';
    if (!settings.enabled || (settings.disabledHosts && settings.disabledHosts.includes(host))) {
      restoreAll(false);
      return 0;
    }

    window.NaiwaAssets.preloadLaughFrames();

    const targets = window.NaiwaPlacement.selectTargets(
      settings,
      Array.from(activeRecords.values()),
      recentCooldown
    );
    for (const target of targets) {
      try { applyTarget(target); } catch (_) {}
    }

    if (activeRecords.size === 0) {
      disguiseViewportPeek('bottom-right');
    }

    userClearedCurrentPage = false;
    updateBadge();
    return activeRecords.size;
  }

  function rehideAll() {
    restoreAll(false);
    recentCooldown.clear();
    setTimeout(() => { hideNaiwas(); }, 70);
  }

  function verifyAliveTargets() {
    if (!settings.enabled || userClearedCurrentPage) return;
    const host = window.location.hostname || '';
    if ((settings.disabledHosts || []).includes(host)) return;

    let removedAny = false;
    for (const [keyEl, record] of Array.from(activeRecords.entries())) {
      if (!keyEl.isConnected) {
        activeRecords.delete(keyEl);
        removedAny = true;
      } else {
        const rect = keyEl.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          try { record.restore(); } catch (_) {}
          activeRecords.delete(keyEl);
          removedAny = true;
        }
      }
    }

    const onlyFallback = activeRecords.size === 1 &&
      Array.from(activeRecords.values())[0].channel === 'viewport-peek';

    if (activeRecords.size === 0 || (onlyFallback && document.querySelectorAll('img, p, video, h1, h2').length >= 4)) {
      if (onlyFallback) restoreAll(false);
      hideNaiwas();
    } else if (removedAny) {
      updateBadge();
    }
  }

  // =========================================================
  // Streaming / Infinite-Scroll Auto-Injection & SPA Watcher
  // =========================================================
  function pruneDistantOffscreenTargets() {
    const vh = window.innerHeight || 800;
    let pruned = 0;
    for (const [keyEl, record] of Array.from(activeRecords.entries())) {
      if (record.channel === 'viewport-peek' || record.channel === 'logo-swap') continue;
      if (!keyEl.isConnected) {
        activeRecords.delete(keyEl);
        pruned++;
        continue;
      }
      const rect = keyEl.getBoundingClientRect();
      // Gently recycle unfound Naiwas that scrolled > 4 screens away so new feed items get fresh slots
      if (rect.bottom < -vh * 4 || rect.top > vh * 4.5) {
        try { record.restore(); } catch (_) {}
        activeRecords.delete(keyEl);
        pruned++;
      }
    }
    return pruned;
  }

  function countNearViewport() {
    const vh = window.innerHeight || 800;
    let count = 0;
    for (const record of activeRecords.values()) {
      if (!record.el || !record.el.isConnected) continue;
      if (record.channel === 'viewport-peek') continue;
      const rect = record.el.getBoundingClientRect();
      if (rect.bottom > -vh * 0.3 && rect.top < vh * 1.75) {
        count++;
      }
    }
    return count;
  }

  function spawnForStreamedContent() {
    if (!settings.enabled || !settings.streamSpawn || userClearedCurrentPage) return;
    const host = window.location.hostname || '';
    if ((settings.disabledHosts || []).includes(host)) return;

    // Clean detached nodes & recycle distant ones when feed gets long
    if (activeRecords.size >= 7) {
      pruneDistantOffscreenTargets();
    }

    if (activeRecords.size >= MAX_ACTIVE_ON_PAGE) return;

    const desiredNear = Math.max(1, Math.min(3, Number(settings.targetCount) || 3));
    const nearNow = countNearViewport();
    if (nearNow >= desiredNear) return;

    const roomLeft = MAX_ACTIVE_ON_PAGE - activeRecords.size;
    const toAdd = Math.min(2, desiredNear - nearNow, roomLeft);
    if (toAdd <= 0) return;

    const picks = window.NaiwaPlacement.selectTargets(
      settings,
      Array.from(activeRecords.values()),
      recentCooldown,
      toAdd,
      { preferViewportOnly: true }
    );

    if (picks.length > 0) {
      for (const target of picks) {
        try { applyTarget(target); } catch (_) {}
      }
      updateBadge();
    }
  }

  function scheduleStreamCheck(delayMs = 750) {
    if (streamDebounceTimer) clearTimeout(streamDebounceTimer);
    streamDebounceTimer = setTimeout(() => {
      streamDebounceTimer = null;
      pendingNewNodes = 0;
      // Check if SPA navigated to a new URL
      if (window.location.href !== lastHref) {
        lastHref = window.location.href;
        if (!userClearedCurrentPage) rehideAll();
        return;
      }
      spawnForStreamedContent();
    }, delayMs);
  }

  function isOwnMutationNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.getAttribute && (node.getAttribute('data-nl-ui') === 'true' || node.hasAttribute('data-nl-disguised'))) {
      return true;
    }
    return Boolean(node.closest && node.closest('[data-nl-ui="true"]'));
  }

  function startStreamWatchers() {
    if (streamObserver || !document.body) return;

    streamObserver = new MutationObserver((mutations) => {
      if (!settings.enabled || !settings.streamSpawn || userClearedCurrentPage) return;
      let addedSubstantial = 0;
      for (const m of mutations) {
        if (!m.addedNodes || m.addedNodes.length === 0) continue;
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1 || isOwnMutationNode(node)) continue;
          const tag = node.tagName;
          if (
            tag === 'IMG' || tag === 'VIDEO' || tag === 'ARTICLE' ||
            tag === 'SECTION' || tag === 'P' || tag === 'LI' ||
            (tag === 'DIV' && node.childElementCount > 0)
          ) {
            addedSubstantial++;
          }
        }
      }
      if (addedSubstantial > 0) {
        pendingNewNodes += addedSubstantial;
        if (pendingNewNodes >= 2) {
          scheduleStreamCheck(750);
        }
      }
    });

    streamObserver.observe(document.body, {
      childList: true,
      subtree: true
    });

    window.addEventListener('scroll', () => {
      if (!settings.enabled || !settings.streamSpawn || userClearedCurrentPage) return;
      const vh = window.innerHeight || 800;
      if (Math.abs(window.scrollY - lastScrollSpawnY) < vh * 0.72) return;
      if (scrollDebounceTimer) clearTimeout(scrollDebounceTimer);
      scrollDebounceTimer = setTimeout(() => {
        scrollDebounceTimer = null;
        lastScrollSpawnY = window.scrollY;
        spawnForStreamedContent();
      }, 420);
    }, { passive: true });

    const onRouteChange = () => {
      if (window.location.href !== lastHref) {
        lastHref = window.location.href;
        if (settings.enabled) {
          userClearedCurrentPage = false;
          setTimeout(rehideAll, 700);
        }
      }
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
  }

  function pulseHint() {
    for (const record of activeRecords.values()) {
      const el = record.focusEl || record.el;
      if (!el || !el.isConnected) continue;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const prevOutline = el.style.outline;
      const prevOffset = el.style.outlineOffset;
      el.style.outline = '2px dashed rgba(67, 160, 71, 0.85)';
      el.style.outlineOffset = '4px';
      setTimeout(() => {
        el.style.outline = prevOutline;
        el.style.outlineOffset = prevOffset;
      }, 1500);
      break;
    }
  }

  // =========================================================
  // Message Bridge & Demo API
  // =========================================================
  if (hasChromeRuntime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.type) return false;

      if (msg.type === 'NAILONG_GET_STATUS') {
        sendResponse({
          hiddenCount: activeRecords.size,
          caughtCount: settings.caughtCount,
          host: window.location.hostname || ''
        });
        return true;
      }

      if (msg.type === 'NAILONG_REHIDE') {
        loadSettings().then((s) => {
          settings = s;
          rehideAll();
          setTimeout(() => { sendResponse({ ok: true, hiddenCount: activeRecords.size }); }, 140);
        });
        return true;
      }

      if (msg.type === 'NAILONG_RESTORE_ALL') {
        restoreAll(true);
        sendResponse({ ok: true, hiddenCount: 0 });
        return true;
      }

      if (msg.type === 'NAILONG_HINT') {
        pulseHint();
        sendResponse({ ok: true, hiddenCount: activeRecords.size });
        return true;
      }

      if (msg.type === 'NAILONG_SETTINGS_UPDATED') {
        loadSettings().then((s) => {
          settings = s;
          if (!settings.enabled || (settings.disabledHosts || []).includes(window.location.hostname || '')) {
            restoreAll(true);
          } else {
            rehideAll();
          }
          sendResponse({ ok: true });
        });
        return true;
      }

      return false;
    });
  }

  window.NailongController = {
    rehide: (overrideSettings) => {
      if (overrideSettings) settings = { ...settings, ...overrideSettings };
      rehideAll();
    },
    swapLogoFirst: () => {
      restoreAll(false);
      // Explicitly prefer the main brand logo in the top-left header (e.g. Bilibili SVG logo)
      const explicitLogo = document.querySelector(
        'svg.logo-img, .inner-logo, .bili-header__bar .header-entry-mini svg, .bili-header__bar a[href*="bilibili.com"] svg, .bili-header__banner svg, header a[href="/"] svg, header a[href="/"] img'
      );
      if (explicitLogo) {
        const r = explicitLogo.getBoundingClientRect();
        if (r.width >= 20 && r.height >= 16 && r.top >= -10 && r.top <= 160) {
          try {
            disguiseLogo(explicitLogo);
            userClearedCurrentPage = false;
            updateBadge();
            return activeRecords.size;
          } catch (_) {}
        }
      }
      const picks = window.NaiwaPlacement.selectTargets(
        { ...settings, mode: 'mixed' },
        [],
        new Set(),
        1,
        { preferLogoFirst: true }
      );
      if (picks.length > 0) {
        try { applyTarget(picks[0]); } catch (_) {}
      }
      userClearedCurrentPage = false;
      updateBadge();
      return activeRecords.size;
    },
    restoreAll: () => restoreAll(true),
    hint: pulseHint,
    floodReplace: (count = 20) => {
      // Strictly replaces REAL DOM elements across the entire page (covers, avatars, buttons, logos, titles, text!)
      const picks = window.NaiwaPlacement.selectTargets(
        { ...settings, mode: 'mixed' },
        Array.from(activeRecords.values()),
        new Set(),
        count,
        { allowTightPacking: true }
      );
      for (const t of picks) {
        try { applyTarget(t); } catch (_) {}
      }
      updateBadge();
      return picks.length;
    },
    testLaughAudio: () => {
      if (window.NailongSound) {
        window.NailongSound.playLaugh(settings.customLaughAudio || '', 3000, settings.volume ?? 0.30);
      }
    },
    getStatus: () => ({
      hiddenCount: activeRecords.size,
      caughtCount: settings.caughtCount,
      gameStarted,
      gameWaveCount,
      gameTargetActive,
      swarmComplete,
      channels: Array.from(activeRecords.values()).map(r => r.channel)
    })
  };

  // Allow Esc key to cleanly exit a flooded screen and restore the original webpage!
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && gameStarted && activeRecords.size > 0) {
      restoreAll(true);
    }
  });

  // Global capture-phase hit-test fallback so clicking ANY visible Naiwa (even behind overlays/links/watermarks)
  // is GUARANTEED to trigger the belly-laugh popup animation!
  document.addEventListener('click', (e) => {
    if (activeRecords.size === 0) return;
    const x = e.clientX;
    const y = e.clientY;
    for (const [keyEl, record] of Array.from(activeRecords.entries())) {
      if (record.catching || !keyEl || !keyEl.isConnected) continue;
      const r = keyEl.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        triggerCatch(keyEl);
        break;
      }
    }
  }, true);

  async function boot() {
    settings = await loadSettings();
    if (!settings.enabled) return;
    if ((settings.disabledHosts || []).includes(window.location.hostname || '')) return;

    setTimeout(() => {
      hideNaiwas();
      startStreamWatchers();
      setTimeout(verifyAliveTargets, 2400);
    }, 520);
  }

  boot();
})();
