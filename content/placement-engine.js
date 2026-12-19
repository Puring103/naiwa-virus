// Smart Tiered Placement Engine for Naiwa Hide & Seek (v1.4)
// 11 Rich Hiding Channels:
//  1. 'logo-swap'      -> Slyly swaps top header/navbar brand logo (<img> or <svg>)
//  2. 'title-swap'     -> Sneaks into or swaps part of h1/h2/h3 headings & card titles
//  3. 'video-cover'    -> Replaces paused <video> posters/frames OR video thumbnail cards
//  4. 'page-bg-lurk'   -> Fuses a deep low-opacity Naiwa directly into section/page background
//  5. 'avatar'         -> Close-up staring headshot in circular/square user avatars
//  6. 'cover-img'      -> Cover <img> (scene-embedded into original photo OR adaptive/B&W swap)
//  7. 'cover-bg'       -> CSS background-image card covers
//  8. 'ascii'          -> Paragraph words rearranged into Naiwa character art
//  9. 'inline-text'    -> Tiny blended/B&W Naiwa tucked seamlessly between sentences inside text
// 10. 'text-watermark' -> Subtle monochrome Naiwa lurking behind a paragraph/blockquote
// 11. 'edge-peek'      -> Deep multi-directional peeks/rises (bottom, top, sides, 4 corners)
// 12. 'viewport-peek'  -> Screen edge/corner deep peek + 100% guaranteed >=1 fallback!

window.NaiwaPlacement = (function () {
  const INTERACTIVE_FORBIDDEN = [
    'form', 'button', 'input', 'textarea', 'select', 'label',
    '[role="dialog"]', '[role="alertdialog"]', '[contenteditable="true"]',
    '.nl-laugh-stage', '[data-nl-ui="true"]'
  ].join(', ');

  const BODY_FORBIDDEN = [
    'nav', 'header', '[role="navigation"]', '[role="menu"]', '[role="menubar"]',
    INTERACTIVE_FORBIDDEN
  ].join(', ');

  const SENSITIVE_RE = /\b(captcha|qrcode|qr-code|verify|verification|sprite)\b/i;
  const LOGO_RE = /\b(logo|brand|site-icon|navbar-brand|home-logo)\b/i;
  const VIDEO_CARD_RE = /\b(video|player|bili-video|ytd-thumbnail|vod|clip|reel|short|media-cover|cover-video)\b/i;
  const ACTION_BTN_RE = /^(关注|已关注|投稿|动态|热门|收藏|历史|消息|大会员|换一换|点赞|投币|转发|分享|首页|发现|创作中心|关注他|Follow|Subscribe|Like|Share)$/i;

  // ------------------------------------------------------------------
  // 0. Unexpected UI Action Buttons / Nav Icons ('button-swap')
  // ------------------------------------------------------------------
  function scanActionButtons(blockedSet) {
    const list = [];
    const seen = new Set();
    const candidates = document.querySelectorAll('a, button, span[role="button"], .header-upload-entry, .right-entry-item, .feed-roll-btn, .follow-btn, .subscribe-btn, [class*="follow"], [class*="upload-entry"]');
    for (const el of candidates) {
      if (seen.has(el) || blockedSet.has(el)) continue;
      seen.add(el);
      if (el.closest('[data-nl-ui="true"], form, input, [role="dialog"]')) continue;
      if (!isElementVisible(el, true)) continue;
      if (el.querySelector('input, select, textarea, video')) continue;

      const text = (el.textContent || '').trim().replace(/\s+/g, '');
      if (text.length === 0 || text.length > 6) continue;
      if (!ACTION_BTN_RE.test(text)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 28 || rect.width > 160 || rect.height < 18 || rect.height > 68) continue;

      let score = 112 + Math.random() * 26;
      if (/^(关注|投稿|换一换|动态|热门|收藏)$/.test(text)) score += 32;
      if (rect.top < 200) score += 16;

      list.push({ el, channel: 'button-swap', label: text, score, rect });
    }
    return list.sort((a, b) => b.score - a.score);
  }

  const CARD_DIRECTIONS = [
    'rise-bottom', 'rise-bottom-left', 'rise-bottom-right',
    'peek-top', 'peek-top-left',
    'peek-left', 'peek-right',
    'corner-br', 'corner-bl', 'corner-tr', 'corner-tl'
  ];

  const VIEWPORT_DIRECTIONS = [
    'bottom-right', 'bottom-left', 'bottom-center',
    'top-right', 'top-left',
    'side-right', 'side-left',
    'corner-br', 'corner-bl'
  ];

  function metaString(el) {
    return [
      el.getAttribute('alt') || '',
      el.getAttribute('title') || '',
      typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || '',
      el.id || '',
      el.getAttribute('src') || ''
    ].join(' ');
  }

  function isElementVisible(el, allowFixed = false) {
    if (!el || !el.isConnected) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) < 0.22) {
      return false;
    }
    if (!allowFixed && (style.position === 'fixed' || style.position === 'sticky')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const vw = window.innerWidth || 1200;
    if (rect.right < 0 || rect.left > vw) return false;
    return true;
  }

  function isInMainContent(el) {
    return Boolean(el.closest('main, article, [role="main"], .content, .article, .feed, .list, .cards, .comments'));
  }

  function scoreViewportPriority(rect, preferViewportOnly = false) {
    const vh = window.innerHeight || 800;
    if (rect.bottom > 40 && rect.top < vh - 16) return 120 + Math.random() * 28;
    if (rect.top >= vh - 16 && rect.top < vh * 1.9) return 85 + Math.random() * 24;
    if (preferViewportOnly) return -1; // Skip distant elements far above/below current scroll view
    if (rect.top >= 0 && rect.top < vh * 4.8) return 45 + Math.random() * 20;
    return 18 + Math.random() * 14;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ------------------------------------------------------------------
  // 1. Top Header / Navbar Brand Logo Swap ('logo-swap')
  // ------------------------------------------------------------------
  function scanLogos(blockedSet) {
    const list = [];
    const headerRoots = document.querySelectorAll('header, nav, [role="banner"], .navbar, .topbar, .site-header, .bili-header, .bili-header__bar, .mini-header');
    const seen = new Set();

    for (const root of headerRoots) {
      const candidates = root.querySelectorAll('img, svg, [class*="logo"], [id*="logo"]');
      for (const el of candidates) {
        if (seen.has(el) || blockedSet.has(el)) continue;
        seen.add(el);
        if (el.closest('[data-nl-ui="true"], button[aria-label*="close" i], input, form')) continue;
        if (!isElementVisible(el, true)) continue;

        const tag = el.tagName.toLowerCase();
        if (tag !== 'img' && tag !== 'svg') continue;
        if (tag === 'img' && (!el.complete || el.naturalWidth < 16)) continue;

        const rect = el.getBoundingClientRect();
        // Typical top logo dimensions
        if (rect.top > 140) continue;
        if (rect.width < 22 || rect.width > 220 || rect.height < 18 || rect.height > 92) continue;

        const isExplicitLogo = LOGO_RE.test(metaString(el)) ||
          Boolean(el.closest('a[href="/"], a[class*="logo"], a[class*="brand"], [class*="logo"], [class*="brand"]'));
        // Prefer left-aligned top brand marks
        const isLeftTop = rect.left < (window.innerWidth || 1200) * 0.42;
        if (!isExplicitLogo && !isLeftTop) continue;

        let score = 95 + Math.random() * 25;
        if (isExplicitLogo) score += 30;
        if (isLeftTop) score += 15;

        list.push({ el, channel: 'logo-swap', score, rect });
      }
    }
    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 2. Headings & Article/Card Titles ('title-swap')
  // ------------------------------------------------------------------
  function scanTitles(blockedSet) {
    const list = [];
    const nodes = document.querySelectorAll('h1, h2, h3, h4, [class*="title"], [class*="heading"], [class*="info--tit"], [class*="info--author"], .channel-link');
    for (const el of nodes) {
      if (blockedSet.has(el)) continue;
      if (el.closest('[data-nl-ui="true"], input, textarea, select, form, [contenteditable="true"]')) continue;
      if (el.closest('[role="menu"]')) continue;
      if (!isElementVisible(el, el.closest('header') !== null)) continue;
      if (el.querySelector('img, svg, input, button, select, video, h1, h2, h3')) continue;
      if (el.children.length > 3) continue;

      const text = (el.textContent || '').trim();
      if (text.length < 3 || text.length > 72) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 46 || rect.height < 14 || rect.height > 120) continue;

      let score = scoreViewportPriority(rect);
      if (el.tagName === 'H1' || el.tagName === 'H2' || el.tagName === 'H3') score += 28;
      if (/tit|title|heading/i.test(metaString(el))) score += 18;
      if (isInMainContent(el)) score += 14;

      list.push({ el, channel: 'title-swap', score, rect });
    }
    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 3. Videos & Video Thumbnail Covers ('video-cover')
  // ------------------------------------------------------------------
  function scanVideos(blockedSet) {
    const list = [];
    const vw = window.innerWidth || 1200;

    // 3a. Actual HTML5 <video> elements (only paused/not actively playing with audio so we never interrupt watching!)
    for (const video of document.querySelectorAll('video')) {
      if (blockedSet.has(video)) continue;
      if (video.closest(INTERACTIVE_FORBIDDEN)) continue;
      if (!isElementVisible(video)) continue;
      // Don't hijack a video the user is actively watching with sound
      if (!video.paused && !video.muted) continue;

      const rect = video.getBoundingClientRect();
      if (rect.width < 140 || rect.height < 90) continue;
      if (rect.width > vw * 0.94 && rect.height > 620) continue;

      const score = scoreViewportPriority(rect) + 45;
      list.push({ el: video, channel: 'video-cover', isVideoTag: true, score, rect });
    }

    // 3b. Video thumbnail card images (Bilibili, YouTube, media feeds, demo video cards)
    for (const img of document.querySelectorAll('img')) {
      if (blockedSet.has(img)) continue;
      if (img.closest(BODY_FORBIDDEN)) continue;
      if (SENSITIVE_RE.test(metaString(img))) continue;
      if (!isElementVisible(img)) continue;
      if (!img.complete || img.naturalWidth < 80 || img.naturalHeight < 50) continue;

      const parentCard = img.closest('[class*="video"], [class*="player"], [class*="bili"], ytd-thumbnail, [data-video], [class*="vod"], [class*="media"]');
      const isVideoThumb = Boolean(parentCard) || VIDEO_CARD_RE.test(metaString(img));
      if (!isVideoThumb) continue;

      const rect = img.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 75) continue;
      const aspect = rect.width / rect.height;
      if (aspect < 0.8 || aspect > 2.6) continue;

      const score = scoreViewportPriority(rect) + 42;
      list.push({ el: img, channel: 'video-cover', isVideoTag: false, score, rect });
    }

    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 4. Deep Page / Section Background Lurk ('page-bg-lurk')
  // ------------------------------------------------------------------
  function scanBackgroundZones(blockedSet) {
    const list = [];
    const selector = 'main, article, section, aside, [class*="container"], [class*="content"], [class*="hero"], [class*="wrapper"], [class*="article"]';
    for (const el of document.querySelectorAll(selector)) {
      if (blockedSet.has(el)) continue;
      if (el.closest(BODY_FORBIDDEN)) continue;
      if (!isElementVisible(el)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 280 || rect.height < 180) continue;

      const score = scoreViewportPriority(rect) + (rect.height >= 240 ? 20 : 0);
      list.push({ el, channel: 'page-bg-lurk', score, rect });
    }
    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 5. Avatars & Square Thumbnails ('avatar')
  // ------------------------------------------------------------------
  function scanAvatars(blockedSet) {
    const list = [];
    for (const img of document.querySelectorAll('img')) {
      if (blockedSet.has(img)) continue;
      if (img.closest(BODY_FORBIDDEN)) continue;
      if (SENSITIVE_RE.test(metaString(img)) || LOGO_RE.test(metaString(img))) continue;
      if (!isElementVisible(img)) continue;
      if (!img.complete || img.naturalWidth < 28 || img.naturalHeight < 28) continue;

      const rect = img.getBoundingClientRect();
      if (rect.width < 36 || rect.width > 136 || rect.height < 36 || rect.height > 136) continue;
      const aspect = rect.width / rect.height;
      if (aspect < 0.76 || aspect > 1.32) continue;

      const style = window.getComputedStyle(img);
      const radius = parseFloat(style.borderRadius) || 0;
      const isRounded = radius >= rect.width * 0.2 || /avatar|portrait|face|head|author|user/i.test(metaString(img));

      let score = scoreViewportPriority(rect);
      if (isRounded) score += 35;
      if (isInMainContent(img)) score += 16;

      list.push({ el: img, channel: 'avatar', score, rect });
    }
    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 6. Standard Covers & CSS background-image Covers
  // ------------------------------------------------------------------
  function scanCovers(blockedSet, relaxed = false) {
    const vw = window.innerWidth || 1200;
    const minW = relaxed ? 72 : 110;
    const minH = relaxed ? 60 : 80;
    const list = [];

    for (const img of document.querySelectorAll('img')) {
      if (blockedSet.has(img)) continue;
      if (img.closest(BODY_FORBIDDEN)) continue;
      if (SENSITIVE_RE.test(metaString(img)) || LOGO_RE.test(metaString(img))) continue;
      if (!isElementVisible(img)) continue;
      if (!img.complete || img.naturalWidth < 50 || img.naturalHeight < 45) continue;

      const rect = img.getBoundingClientRect();
      if (rect.width < minW || rect.height < minH) continue;
      if (rect.width > vw * 0.94 && rect.height > 500) continue;
      const aspect = rect.width / rect.height;
      if (aspect < 0.36 || aspect > 3.3) continue;

      let score = scoreViewportPriority(rect);
      if (rect.width >= 145 && rect.width <= 580 && rect.height >= 95 && rect.height <= 420) score += 34;
      if (isInMainContent(img)) score += 14;

      list.push({ el: img, channel: 'cover-img', score, rect });
    }

    const bgNodes = document.querySelectorAll('div[style*="background"], a[style*="background"], figure, [class*="cover"], [class*="thumb"], [class*="poster"], [class*="banner"]');
    for (const el of bgNodes) {
      if (blockedSet.has(el)) continue;
      if (el.closest(BODY_FORBIDDEN)) continue;
      if (SENSITIVE_RE.test(metaString(el))) continue;
      if (!isElementVisible(el)) continue;
      if (el.querySelector('img, video, input, button')) continue;

      const style = window.getComputedStyle(el);
      if (!style.backgroundImage || !style.backgroundImage.includes('url(')) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < minW || rect.height < minH) continue;
      if (rect.width > vw * 0.92 && rect.height > 480) continue;
      const aspect = rect.width / rect.height;
      if (aspect < 0.4 || aspect > 3.2) continue;
      if ((el.textContent || '').trim().length > 65) continue;

      let score = scoreViewportPriority(rect) + 18;
      if (isInMainContent(el)) score += 12;

      list.push({ el, channel: 'cover-bg', score, rect });
    }

    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 7. Text Blocks (ASCII art / inline-text / text-watermark)
  // ------------------------------------------------------------------
  function scanTextBlocks(blockedSet, relaxed = false) {
    const selector = relaxed
      ? 'p, blockquote, figcaption, li, dd, article div, main div, section div, [class*="info--desc"], [class*="info--date"], [class*="info--author"]'
      : 'p, blockquote, article div, main div, section p, li, dd, [class*="info--tit"], [class*="info--author"], [class*="info--date"]';
    const minChars = relaxed ? 6 : 10;
    const minW = relaxed ? 80 : 100;
    const minH = relaxed ? 16 : 20;
    const list = [];

    for (const el of document.querySelectorAll(selector)) {
      if (blockedSet.has(el)) continue;
      if (el.closest(BODY_FORBIDDEN)) continue;
      if (el.closest('pre, code, script, style, svg, table')) continue;
      if (!isElementVisible(el)) continue;

      if (el.querySelector('img, video, audio, iframe, input, textarea, select, button, canvas, svg, p, ul, ol, h1, h2, h3, table')) {
        continue;
      }
      if (el.children.length > 5) continue;

      const text = (el.textContent || '').trim();
      if (text.length < minChars || text.length > 760) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < minW || rect.height < minH || rect.height > 460) continue;

      let score = scoreViewportPriority(rect);
      if (el.tagName === 'P' || el.tagName === 'BLOCKQUOTE') score += 28;
      if (text.length >= 36 && text.length <= 280) score += 22;
      if (isInMainContent(el)) score += 14;

      list.push({ el, textLen: text.length, score, rect });
    }
    return list.sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------------
  // 8. Card / Container Multi-Directional Edge Peeks
  // ------------------------------------------------------------------
  function scanPeekContainers(blockedSet) {
    const vw = window.innerWidth || 1200;
    const selector = 'article, section, aside, blockquote, figure, [class*="card"], [class*="panel"], [class*="box"], [class*="post"], [class*="item"], [class*="comment"]';
    const list = [];

    for (const el of document.querySelectorAll(selector)) {
      if (blockedSet.has(el)) continue;
      if (el.closest(BODY_FORBIDDEN)) continue;
      if (!isElementVisible(el)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 170 || rect.height < 95) continue;
      if (rect.width > vw * 0.96 && rect.height > 920) continue;

      let score = scoreViewportPriority(rect);
      if (rect.width >= 200 && rect.width <= 760 && rect.height >= 110 && rect.height <= 520) score += 30;
      if (isInMainContent(el)) score += 12;

      list.push({ el, channel: 'edge-peek', score, rect });
    }
    return list.sort((a, b) => b.score - a.score);
  }

  function hasSpatialConflict(candidate, chosenList, activeElements, allowTightPacking = false) {
    if (!candidate.el) return false;
    const allExisting = [...chosenList, ...activeElements];
    for (const item of allExisting) {
      const otherEl = item.el || item;
      if (!otherEl || otherEl.nodeType !== 1) continue;
      if (otherEl === candidate.el) return true;
      if (candidate.channel !== 'page-bg-lurk' && item.channel !== 'page-bg-lurk') {
        if (otherEl.contains(candidate.el) || candidate.el.contains(otherEl)) return true;
      }
      if (!allowTightPacking) {
        const r1 = candidate.rect;
        const r2 = item.rect || (otherEl.getBoundingClientRect ? otherEl.getBoundingClientRect() : null);
        if (r1 && r2 && candidate.channel !== 'page-bg-lurk' && item.channel !== 'page-bg-lurk') {
          const dx = (r1.left + r1.width / 2) - (r2.left + r2.width / 2);
          const dy = (r1.top + r1.height / 2) - (r2.top + r2.height / 2);
          if (Math.hypot(dx, dy) < 84) return true;
        }
      }
    }
    return false;
  }

  function pickFromPool(pool, chosenList, activeElements, allowTightPacking = false) {
    const scanLimit = allowTightPacking ? pool.length : Math.min(18, pool.length);
    const eligible = pool.slice(0, scanLimit).filter(c => !hasSpatialConflict(c, chosenList, activeElements, allowTightPacking));
    if (eligible.length === 0) return null;
    return eligible[Math.floor(Math.random() * Math.min(allowTightPacking ? 8 : 5, eligible.length))];
  }

  /**
   * Selects `desiredCount` targets across ALL available real DOM channels.
   * When `desiredCount > 6` or `options.allowTightPacking`, allows replacing neighboring elements
   * across the whole visible page until EVERY cover, title, avatar, button & text block is replaced!
   */
  function selectTargets(settings, activeRecordsList = [], recentCooldownSet = new Set(), countOverride = null, options = {}) {
    const desiredCount = Math.max(1, Math.min(110, Number(countOverride || settings.targetCount || 3)));
    const mode = settings.mode || 'mixed';
    const viewportOnly = Boolean(options.preferViewportOnly);
    const allowTightPacking = Boolean(options.allowTightPacking || desiredCount >= 5 || activeRecordsList.length >= 4);
    const avoidPoints = Array.isArray(options.avoidPoints) ? options.avoidPoints : [];
    const minAvoidDist = allowTightPacking ? 75 : 130;

    function isTooCloseToAvoid(item) {
      if (!avoidPoints.length || !item.rect) return false;
      const cx = item.rect.left + item.rect.width / 2;
      const cy = item.rect.top + item.rect.height / 2;
      for (let i = 0; i < avoidPoints.length; i++) {
        const pt = avoidPoints[i];
        const dx = cx - pt.x;
        const dy = cy - pt.y;
        const r = i === 0 ? minAvoidDist * 1.35 : minAvoidDist;
        if (dx * dx + dy * dy < r * r) return true;
      }
      return false;
    }

    const blockedSet = new Set(recentCooldownSet);
    const activeChannels = new Set();
    const usedViewportDirs = new Set();
    const usedCardDirs = new Set();

    for (const r of activeRecordsList) {
      if (r.el) blockedSet.add(r.el);
      if (r.hostEl) blockedSet.add(r.hostEl);
      if (r.channel) activeChannels.add(r.channel);
      if (r.channel === 'viewport-peek' && r.direction) usedViewportDirs.add(r.direction);
      if (r.channel === 'edge-peek' && r.direction) usedCardDirs.add(r.direction);
    }

    const filterNearViewport = (arr) => {
      if (!viewportOnly) return arr;
      const vh = window.innerHeight || 800;
      return arr.filter(item => item.rect && item.rect.bottom > 20 && item.rect.top < vh * 1.85);
    };

    const buttons = (mode === 'mixed' || mode === 'peek') ? filterNearViewport(scanActionButtons(blockedSet)) : [];
    const logos = (mode === 'mixed' || mode === 'image') ? filterNearViewport(scanLogos(blockedSet)) : [];
    const titles = (mode === 'mixed' || mode === 'text') ? filterNearViewport(scanTitles(blockedSet)) : [];
    const videos = (mode === 'mixed' || mode === 'image') ? filterNearViewport(scanVideos(blockedSet)) : [];
    const bgZones = (mode === 'mixed' || mode === 'peek') ? filterNearViewport(scanBackgroundZones(blockedSet)) : [];
    const avatars = (mode === 'mixed' || mode === 'image') ? filterNearViewport(scanAvatars(blockedSet)) : [];
    const covers = (mode === 'mixed' || mode === 'image') ? filterNearViewport(scanCovers(blockedSet, false)) : [];
    const rawTexts = (mode === 'mixed' || mode === 'text' || mode === 'ascii') ? filterNearViewport(scanTextBlocks(blockedSet, false)) : [];
    const peeks = (mode === 'mixed' || mode === 'peek') ? filterNearViewport(scanPeekContainers(blockedSet)) : [];

    const asciiPool = rawTexts.filter(t => t.textLen >= 34).map(t => ({ ...t, channel: 'ascii' }));
    const inlinePool = rawTexts.filter(t => t.textLen >= 24).map(t => ({ ...t, channel: 'inline-text' }));
    const watermarkPool = rawTexts.filter(t => t.rect.height >= 50).map(t => ({ ...t, channel: 'text-watermark' }));

    const chosen = [];
    if (options.preferLogoFirst && logos.length > 0) {
      chosen.push({ ...logos[0] });
    }

    function assignDirection(item) {
      if (item.channel === 'edge-peek') {
        const avail = CARD_DIRECTIONS.filter(d => !usedCardDirs.has(d));
        const dir = (avail.length ? avail : CARD_DIRECTIONS)[Math.floor(Math.random() * (avail.length || CARD_DIRECTIONS.length))];
        usedCardDirs.add(dir);
        item.direction = dir;
      }
      return item;
    }

    // Prioritize channels not currently active on the page for maximum surprise & variety!
    let candidatePools = [];
    if (mode === 'mixed') {
      // Favor weird, surprising UI spots first (buttons, logos, titles, inline text, peeks)
      // so Naiwa isn't just sitting on video covers where it feels too expected!
      candidatePools = [
        { key: 'button-swap', pool: buttons },
        { key: 'logo-swap', pool: logos },
        { key: 'title-swap', pool: titles },
        { key: 'inline-text', pool: inlinePool },
        { key: 'edge-peek', pool: peeks },
        { key: 'avatar', pool: avatars },
        { key: 'ascii', pool: asciiPool },
        { key: 'text-watermark', pool: watermarkPool },
        { key: 'page-bg-lurk', pool: bgZones },
        { key: 'video-cover', pool: videos },
        { key: 'cover', pool: covers }
      ].filter(p => p.pool.length > 0);

      // Put fresh (currently unused) channels first, shuffled so we never camp the same button bar!
      const fresh = shuffle(candidatePools.filter(p => !activeChannels.has(p.key)));
      const used = shuffle(candidatePools.filter(p => activeChannels.has(p.key)));
      candidatePools = [...fresh, ...used];
    } else if (mode === 'image') {
      candidatePools = shuffle([
        { key: 'video-cover', pool: videos },
        { key: 'logo-swap', pool: logos },
        { key: 'cover', pool: covers },
        { key: 'avatar', pool: avatars }
      ].filter(p => p.pool.length > 0));
    } else if (mode === 'text' || mode === 'ascii') {
      candidatePools = shuffle([
        { key: 'title-swap', pool: titles },
        { key: 'ascii', pool: asciiPool },
        { key: 'inline-text', pool: inlinePool },
        { key: 'text-watermark', pool: watermarkPool }
      ].filter(p => p.pool.length > 0));
    } else if (mode === 'peek') {
      candidatePools = shuffle([
        { key: 'edge-peek', pool: peeks },
        { key: 'page-bg-lurk', pool: bgZones }
      ].filter(p => p.pool.length > 0));
    }

    // Tier 1: Round-robin across diverse REAL DOM pools (buttons, logos, titles, covers, avatars, text!)
    let safety = 0;
    const maxRounds = allowTightPacking ? 120 : 24;
    while (chosen.length < desiredCount && candidatePools.length > 0 && safety < maxRounds) {
      safety++;
      let pickedAny = false;
      for (const entry of candidatePools) {
        if (chosen.length >= desiredCount) break;
        const filteredPool = avoidPoints.length ? entry.pool.filter(it => !isTooCloseToAvoid(it)) : entry.pool;
        const usePool = filteredPool.length > 0 ? filteredPool : entry.pool;
        const pick = pickFromPool(usePool, chosen, activeRecordsList, allowTightPacking);
        if (pick) {
          chosen.push(assignDirection({ ...pick }));
          pickedAny = true;
        }
      }
      if (!pickedAny) break;
    }

    // For streaming/infinite-scroll injection, return only genuine newly visible targets (no duplicate viewport fallback)
    if (viewportOnly) {
      return chosen;
    }

    // Fill remaining slots with sneaky viewport-edge peeks if needed (or when respawning on sparse pages)
    while (chosen.length < desiredCount && (mode === 'mixed' || mode === 'peek' || chosen.length === 0)) {
      const avail = VIEWPORT_DIRECTIONS.filter(d => !usedViewportDirs.has(d));
      if (avail.length === 0) break;
      const dir = avail[Math.floor(Math.random() * avail.length)];
      usedViewportDirs.add(dir);
      chosen.push({ el: null, channel: 'viewport-peek', direction: dir, score: 15 });
    }

    // Tier 2: Relaxed scan fallback
    if (chosen.length === 0) {
      const relaxed = [
        ...scanCovers(blockedSet, true),
        ...scanTextBlocks(blockedSet, true).map(t => ({ ...t, channel: 'inline-text' }))
      ];
      const pick = pickFromPool(relaxed, chosen, activeRecordsList);
      if (pick) chosen.push(pick);
    }

    // Tier 3: 100% GUARANTEED >= 1 fallback on ANY page!
    if (chosen.length === 0) {
      const dir = VIEWPORT_DIRECTIONS[Math.floor(Math.random() * VIEWPORT_DIRECTIONS.length)];
      chosen.push({ el: null, channel: 'viewport-peek', direction: dir, score: 1 });
    }

    return chosen;
  }

  return {
    selectTargets
  };
})();
