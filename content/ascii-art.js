// Authentic Naiwa (奶蛙) Character Art Generator
// Silhouettes calibrated to the REAL Naiwa bottle/pear-dome shape (narrow bald dome tapering into wide round belly)
// Samples characters directly from the replaced paragraph so it blends into the page's prose.

window.NailongAsciiArt = (function () {
  // Real Naiwa bottle/pear shape (smooth narrow dome head, two big green-rimmed eyes near top, crossed-arm bulge, giant belly)
  const FULL_TEMPLATE = [
    '........OOOO........',
    '......OOBBBBOO......',
    '.....OBGEBBGEBO.....',
    '.....OBBBBBBBBO.....',
    '.....OBBMMMMBBO.....',
    '....OOBBBBBBBBOO....',
    '...OBBBBBBBBBBBBO...',
    '..OBBBBUUUUUUBBBBO..',
    '.OBBBOOOOOOOOOOBBBO.',
    '.OBBBOOOOOOOOOOBBBO.',
    '..OBBUUUUUUUUUUBBO..',
    '..OBBUUUUUUUUUUBBO..',
    '..OBBUUUUUUUUUUBBO..',
    '...OBBUUUUUUUUBBO...',
    '....OBBBBBBBBBBO....',
    '.....OOOOOOOOOO.....'
  ];

  // Compact close-up "奶蛙凝视" dome headshot
  const HEAD_STARE_TEMPLATE = [
    '.......OOOOOO.......',
    '.....OOBBBBBBOO.....',
    '....OBBEBBBBBBEO....',
    '....OBBGEBBGEBBO....',
    '....OBBBBBBBBBBO....',
    '....OBBBMMMMBBBO....',
    '...OOBBBBBBBBBBOO...',
    '..OBBBBBBBBBBBBBBO..',
    '.OBBBBUUUUUUUUBBBBO.',
    '.OBBBOOOOOOOOOOBBBO.'
  ];

  const FALLBACK_CJK = '奶蛙凝视着你哈哈哈哈齁齁齁圆滚滚大肚皮绿眼睛藏在这里等你发现';
  const FALLBACK_LATIN = 'NAIWAHAHAHAHASTARINGATYOUFINDME';

  function extractCharsFromText(rawText) {
    const cleaned = (rawText || '').replace(/\s+/g, '');
    const cjkMatches = cleaned.match(/[\u4e00-\u9fff]/g);
    if (cjkMatches && cjkMatches.length >= 6) {
      return { isCJK: true, chars: cjkMatches };
    }
    const latinMatches = cleaned.match(/[A-Za-z0-9]/g);
    if (latinMatches && latinMatches.length >= 8) {
      return { isCJK: false, chars: latinMatches };
    }
    return { isCJK: true, chars: FALLBACK_CJK.split('') };
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function createCharacterArtElement(rawText, styleInfo = {}) {
    const { isCJK, chars } = extractCharsFromText(rawText);
    const pool = chars.length > 0 ? chars : (isCJK ? FALLBACK_CJK.split('') : FALLBACK_LATIN.split(''));

    const availableWidth = styleInfo.width || 300;
    const availableHeight = styleInfo.height || 140;
    const baseFontSize = clamp(styleInfo.fontSize || 14, 11, 18);

    const artStyle = styleInfo.artStyle === 'head'
      ? 'head'
      : styleInfo.artStyle === 'full'
        ? 'full'
        : (availableHeight < 115 || Math.random() < 0.5 ? 'head' : 'full');

    const gridRows = artStyle === 'head' ? HEAD_STARE_TEMPLATE : FULL_TEMPLATE;
    const cols = gridRows[0].length;

    const idealCell = Math.floor(Math.min(baseFontSize * 0.92, (availableWidth - 12) / cols));
    const cellSize = clamp(idealCell, 8, 16);

    const wrapper = document.createElement('div');
    wrapper.className = 'nl-ascii-wrapper';
    wrapper.setAttribute('role', 'button');
    wrapper.setAttribute('tabindex', '0');
    wrapper.setAttribute('aria-label', '藏在文字里的奶蛙，点击抓获！');

    const grid = document.createElement('div');
    grid.className = 'nl-ascii-grid';
    grid.style.gridTemplateColumns = `repeat(${cols}, ${cellSize}px)`;
    grid.style.gridAutoRows = `${cellSize}px`;
    grid.style.fontSize = `${Math.max(8, cellSize - 1)}px`;
    grid.style.lineHeight = `${cellSize}px`;

    if (styleInfo.color) grid.style.color = styleInfo.color;
    if (styleInfo.fontFamily) grid.style.fontFamily = styleInfo.fontFamily;

    const tintGreenEye = styleInfo.toneStyle !== 'bw' && styleInfo.camouflageLevel === 'vivid';

    let idx = 0;
    const nextChar = () => {
      const ch = pool[idx % pool.length];
      idx++;
      return ch;
    };

    for (let r = 0; r < gridRows.length; r++) {
      const row = gridRows[r];
      for (let c = 0; c < cols; c++) {
        const code = row[c] || '.';
        const span = document.createElement('span');
        span.className = 'nl-ascii-cell';

        if (code === '.') {
          span.classList.add('nl-ascii-empty');
        } else if (code === 'G') {
          span.classList.add('nl-ascii-eye', 'nl-ascii-eye-green');
          span.textContent = isCJK ? '◉' : 'O';
          if (tintGreenEye) span.style.color = '#2E9E3B';
        } else if (code === 'E') {
          span.classList.add('nl-ascii-eye');
          span.textContent = isCJK ? '●' : '@';
          if (tintGreenEye) span.style.color = '#43B84A';
        } else if (code === 'M') {
          span.classList.add('nl-ascii-mouth');
          span.textContent = isCJK ? '一' : '_';
        } else if (code === 'U') {
          span.classList.add('nl-ascii-belly');
          span.textContent = nextChar();
        } else if (code === 'O') {
          span.classList.add('nl-ascii-outline');
          span.textContent = nextChar();
        } else {
          span.classList.add('nl-ascii-body');
          span.textContent = nextChar();
        }

        grid.appendChild(span);
      }
    }

    wrapper.appendChild(grid);
    return wrapper;
  }

  return {
    createCharacterArtElement
  };
})();
