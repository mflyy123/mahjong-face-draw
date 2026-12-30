const categoryNames = {
  classic_face: "經典臉部",
  cartoon_symbols: "漫畫符號",
  q_cartoon: "卡通 Q 版",
  q_animals: "動物 Q 版",
  mahjong_poker: "樸克麻將"
};

const storageKey = "faceDrawMachineState:v5";
const dataCacheKey = "faceDrawMachineData:v2";
const remoteDataBaseUrl = "https://mflyy123.github.io/mahjong-face-draw/";
const dataVersionFile = { local: "data-version.json", remote: "data-version.json" };
const dataFiles = [
  { key: "mahjongData", local: "mahjong.json", remote: "麻將抽獎機_分類.json" },
  { key: "pokerOtherData", local: "poker-other.json", remote: "德州撲克其他規則_分類.json" },
  { key: "pokerFaceData", local: "poker-face.json", remote: "德州撲克畫臉任務_分類.json" },
  { key: "patternData", local: "face-patterns.json", remote: "畫臉圖形_分類.json" }
];
const bagKeys = [
  "moneyBag",
  "faceBag",
  "pokerOtherBag",
  "pokerFaceBag",
  "pokerPatternBag",
  "patternBag",
  "standalonePatternBag"
];

const state = {
  mode: null,
  mahjongData: null,
  pokerOtherData: null,
  pokerFaceData: null,
  patternData: null,
  dataVersion: null,
  dataUpdatedAt: null,
  moneyBag: [],
  faceBag: [],
  pokerOtherBag: [],
  pokerFaceBag: [],
  pokerPatternBag: [],
  patternBag: [],
  standalonePatternBag: [],
  uiSnapshots: {}
};

const els = {
  app: document.querySelector(".app"),
  modeTabs: document.querySelectorAll(".mode-tab[data-mode]"),
  appEyebrow: document.querySelector("#app-eyebrow"),
  appTitle: document.querySelector("#app-title"),
  heroCards: [
    document.querySelector("#hero-card-1"),
    document.querySelector("#hero-card-2"),
    document.querySelector("#hero-card-3")
  ],
  mahjongView: document.querySelector("#mahjong-view"),
  patternView: document.querySelector("#pattern-view"),
  moneyTitle: document.querySelector("#money-title"),
  primaryPanelLabel: document.querySelector("#primary-panel-label"),
  moneyText: document.querySelector("#money-text"),
  moneyEffect: document.querySelector("#money-effect"),
  faceTitle: document.querySelector("#face-title"),
  faceCondition: document.querySelector("#face-condition"),
  facePattern: document.querySelector("#face-pattern"),
  mahjongPatternVisual: document.querySelector("#mahjong-pattern-visual"),
  mahjongPatternImage: document.querySelector("#mahjong-pattern-image"),
  mahjongPatternHint: document.querySelector("#mahjong-pattern-hint"),
  standalonePatternTitle: document.querySelector("#standalone-pattern-title"),
  standalonePatternMeta: document.querySelector("#standalone-pattern-meta"),
  standalonePatternHint: document.querySelector("#standalone-pattern-hint"),
  patternVisual: document.querySelector("#pattern-visual"),
  patternImage: document.querySelector("#pattern-image"),
  drawButton: document.querySelector("#draw-button"),
  resetButton: document.querySelector("#reset-button"),
  backButton: document.querySelector("#back-button"),
  updateDataButton: document.querySelector("#home-update-data-button"),
  dataStatus: document.querySelector("#data-status"),
  primaryCountLabel: document.querySelector("#primary-count-label"),
  secondaryCountLabel: document.querySelector("#secondary-count-label"),
  moneyCount: document.querySelector("#money-count"),
  faceCount: document.querySelector("#face-count"),
  patternCount: document.querySelector("#pattern-count"),
  thirdCountLabel: document.querySelector("#third-count-label")
};

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function getRemoteDataUrl(path) {
  const url = new URL(path, remoteDataBaseUrl);
  url.searchParams.set("v", Date.now().toString());
  return url.toString();
}

function formatUpdatedAt(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatDataVersion() {
  const version = state.dataVersion || {};
  const versionText = version.version ? `版本 ${version.version}` : "內建版本";
  const dateText = version.updated_at || formatUpdatedAt(state.dataUpdatedAt);
  return dateText ? `資料版本：${versionText}｜${dateText}` : `資料版本：${versionText}`;
}

function getVersionToken(version) {
  if (!version) return "";
  return version.hash || version.version || "";
}

function resolvePatternImage(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return path;
}

function remotePatternImage(path) {
  if (!path || /^https?:\/\//i.test(path)) return "";
  return new URL(path, remoteDataBaseUrl).toString();
}

function setPatternImage(imageEl, visualEl, imagePath, fallbackVisual = "") {
  const holder = visualEl.closest(".mini-face, .preview-face");
  holder.classList.remove("has-pattern-image");
  imageEl.removeAttribute("src");
  imageEl.alt = "";
  imageEl.onerror = null;

  if (!imagePath) {
    visualEl.textContent = fallbackVisual;
    return;
  }

  imageEl.alt = "畫臉參考圖";
  visualEl.textContent = "";
  holder.classList.add("has-pattern-image");
  imageEl.onerror = () => {
    const remoteUrl = remotePatternImage(imagePath);
    if (remoteUrl && imageEl.src !== remoteUrl) {
      imageEl.src = remoteUrl;
      return;
    }
    visualEl.textContent = fallbackVisual;
    holder.classList.remove("has-pattern-image");
  };
  imageEl.onload = () => holder.classList.add("has-pattern-image");
  imageEl.src = resolvePatternImage(imagePath);
}

function updateDataStatus(message) {
  els.dataStatus.textContent = message || formatDataVersion();
}

function isDataBundleValid(bundle) {
  return Boolean(
    bundle &&
    bundle.mahjongData &&
    Array.isArray(bundle.mahjongData.money_rules) &&
    bundle.mahjongData.draw_pattern_policy &&
    Array.isArray(bundle.mahjongData.draw_pattern_policy.condition_rules) &&
    bundle.pokerOtherData &&
    Array.isArray(bundle.pokerOtherData.other_rules) &&
    bundle.pokerFaceData &&
    Array.isArray(bundle.pokerFaceData.face_task_rules) &&
    bundle.patternData &&
    Array.isArray(bundle.patternData.patterns)
  );
}

function readCachedDataBundle() {
  try {
    const raw = window.localStorage.getItem(dataCacheKey);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!cached || !isDataBundleValid(cached.data)) return null;
    return cached;
  } catch (error) {
    window.localStorage.removeItem(dataCacheKey);
    return null;
  }
}

function saveCachedDataBundle(data, updatedAt, dataVersion) {
  try {
    window.localStorage.setItem(dataCacheKey, JSON.stringify({
      version: 1,
      updatedAt,
      dataVersion,
      data
    }));
  } catch (error) {
    // The updated data still works for this session when storage is unavailable.
  }
}

function applyDataBundle(bundle, options = {}) {
  const { updatedAt = null, resetBags = true, dataVersion = null } = options;
  state.mahjongData = cloneJson(bundle.mahjongData);
  state.pokerOtherData = cloneJson(bundle.pokerOtherData);
  state.pokerFaceData = cloneJson(bundle.pokerFaceData);
  state.patternData = cloneJson(bundle.patternData);
  state.dataVersion = dataVersion;
  state.dataUpdatedAt = updatedAt;

  if (resetBags) {
    refillMahjongBags();
    refillPokerBags();
    refillStandalonePatternBag();
  }

  updateDataStatus();
}

function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function getPatternGroup(pattern) {
  return pattern.variant_group || pattern.category || pattern.id || pattern.title;
}

function buildVariedPatternDrawOrder(patterns) {
  const groups = new Map();
  shuffle(patterns).forEach((pattern) => {
    const group = getPatternGroup(pattern);
    if (!groups.has(group)) {
      groups.set(group, []);
    }
    groups.get(group).push(pattern);
  });

  const drawOrder = [];
  let lastGroup = "";

  while (drawOrder.length < patterns.length) {
    const candidates = [...groups.entries()].filter(([group, items]) => items.length && group !== lastGroup);
    const available = candidates.length
      ? candidates
      : [...groups.entries()].filter(([, items]) => items.length);
    const largestGroupSize = Math.max(...available.map(([, items]) => items.length));
    const largestGroups = available.filter(([, items]) => items.length === largestGroupSize);
    const [group, items] = largestGroups[Math.floor(Math.random() * largestGroups.length)];
    drawOrder.push(items.pop());
    lastGroup = group;
  }

  return drawOrder;
}

function shufflePatternPool(patterns) {
  const activePatterns = patterns.filter((pattern) => pattern.active !== false);
  // Pure random shuffle of the whole pool so every pattern, including newly
  // added ones, has the same chance in every round. takeFromBag() pops
  // from the end, so the shuffled list is used as-is.
  return shuffle(activePatterns);
}

function snapshotUi() {
  return {
    moneyTitle: els.moneyTitle.textContent,
    moneyText: els.moneyText.textContent,
    moneyEffect: els.moneyEffect.textContent,
    faceTitle: els.faceTitle.textContent,
    faceCondition: els.faceCondition.textContent,
    facePattern: els.facePattern.textContent,
    mahjongPatternVisual: els.mahjongPatternVisual.textContent,
    mahjongPatternImage: els.mahjongPatternImage.getAttribute("src") || "",
    mahjongPatternHint: els.mahjongPatternHint.textContent,
    standalonePatternTitle: els.standalonePatternTitle.textContent,
    standalonePatternMeta: els.standalonePatternMeta.textContent,
    standalonePatternHint: els.standalonePatternHint.textContent,
    patternVisual: els.patternVisual.textContent,
    patternImage: els.patternImage.getAttribute("src") || "",
    drawButtonText: els.drawButton.textContent,
    miniHandSurface: els.mahjongPatternVisual.closest(".mini-face").classList.contains("hand-surface"),
    previewHandSurface: els.patternVisual.closest(".preview-face").classList.contains("hand-surface")
  };
}

function applyUiSnapshot(snapshot) {
  if (!snapshot) return;

  [
    "moneyTitle",
    "moneyText",
    "moneyEffect",
    "faceTitle",
    "faceCondition",
    "facePattern",
    "mahjongPatternVisual",
    "mahjongPatternHint",
    "standalonePatternTitle",
    "standalonePatternMeta",
    "standalonePatternHint",
    "patternVisual"
  ].forEach((key) => {
    if (typeof snapshot[key] === "string" && els[key]) {
      els[key].textContent = snapshot[key];
    }
  });

  if (typeof snapshot.drawButtonText === "string") {
    els.drawButton.textContent = snapshot.drawButtonText;
  }

  setPatternImage(els.mahjongPatternImage, els.mahjongPatternVisual, snapshot.mahjongPatternImage);
  setPatternImage(els.patternImage, els.patternVisual, snapshot.patternImage);
  els.mahjongPatternVisual.closest(".mini-face").classList.toggle("hand-surface", Boolean(snapshot.miniHandSurface));
  els.patternVisual.closest(".preview-face").classList.toggle("hand-surface", Boolean(snapshot.previewHandSurface));
}

function saveCurrentUiSnapshot() {
  state.uiSnapshots[state.mode] = snapshotUi();
}

function getBagState() {
  return bagKeys.reduce((bags, key) => {
    bags[key] = state[key];
    return bags;
  }, {});
}

function applyBagState(bags) {
  if (!bags) return;

  bagKeys.forEach((key) => {
    if (Array.isArray(bags[key])) {
      state[key] = bags[key];
    }
  });
}

function saveAppState() {
  try {
    if (state.mode) {
      saveCurrentUiSnapshot();
    }
    window.localStorage.setItem(storageKey, JSON.stringify({
      version: 5,
      dataToken: getVersionToken(state.dataVersion),
      mode: state.mode,
      bags: getBagState(),
      uiSnapshots: state.uiSnapshots
    }));
  } catch (error) {
    // Storage can be unavailable in some embedded browsers. The app still works without persistence.
  }
}

function restoreAppState(options = {}) {
  const { restoreMode = false } = options;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return false;

    const saved = JSON.parse(raw);
    if (!saved || saved.version !== 5) return false;

    applyBagState(saved.bags);
    // Bags saved under older data do not contain newly added patterns, so
    // they would never be drawn. Refill pattern bags when data changed.
    if (saved.dataToken !== getVersionToken(state.dataVersion)) {
      state.patternBag = shufflePatternPool(state.patternData.patterns);
      state.pokerPatternBag = shufflePatternPool(state.patternData.patterns);
      state.standalonePatternBag = shufflePatternPool(state.patternData.patterns);
    }
    state.uiSnapshots = saved.uiSnapshots || {};
    if (restoreMode && saved.mode) {
      setMode(saved.mode, { persist: false, restore: true });
    }
    return true;
  } catch (error) {
    window.localStorage.removeItem(storageKey);
    return false;
  }
}

function showHome(options = {}) {
  const { persist = true } = options;
  if (state.mode) {
    saveCurrentUiSnapshot();
  }
  state.mode = null;
  els.app.classList.remove("has-mode", "pattern-mode", "poker-mode");
  els.modeTabs.forEach((tab) => tab.classList.remove("active"));
  els.mahjongView.classList.remove("active");
  els.patternView.classList.remove("active");
  updateDataStatus();
  if (persist) {
    saveAppState();
  }
}

function refillMahjongBags() {
  state.moneyBag = shuffle(state.mahjongData.money_rules);
  state.faceBag = shuffle(state.mahjongData.draw_pattern_policy.condition_rules);
  state.patternBag = shufflePatternPool(state.patternData.patterns);
  updateCounts();
}

function refillPokerBags() {
  state.pokerOtherBag = shuffle(state.pokerOtherData.other_rules);
  state.pokerFaceBag = shuffle(state.pokerFaceData.face_task_rules);
  state.pokerPatternBag = shufflePatternPool(state.patternData.patterns);
  updateCounts();
}

function refillStandalonePatternBag() {
  state.standalonePatternBag = shufflePatternPool(state.patternData.patterns);
  updateCounts();
}

function takeFromBag(bagName, source) {
  if (!state[bagName].length) {
    state[bagName] = bagName.toLowerCase().includes("pattern")
      ? shufflePatternPool(source)
      : shuffle(source);
  }
  return state[bagName].pop();
}

function faceOnlyPlacements(options = []) {
  return options.filter((placement) => !placement.includes("手"));
}

function pickPlacement(pattern) {
  const faceOptions = faceOnlyPlacements(pattern.placement_options || []);
  const options = faceOptions.length
    ? faceOptions
    : ["左臉頰", "右臉頰", "額頭側邊", "鼻下", "下巴"];
  return options[Math.floor(Math.random() * options.length)];
}

function cleanFaceHint(hint = "") {
  return hint
    .replace(/臉頰或手背/g, "臉頰")
    .replace(/額頭或手背/g, "額頭")
    .replace(/臉側或手背/g, "臉側")
    .replace(/[、，,或及和]?手心/g, "")
    .replace(/[、，,或及和]?手背/g, "")
    .replace(/臉上上/g, "臉上")
    .replace(/\s+/g, " ")
    .trim();
}

function updateCounts() {
  if (!state.mode) {
    return;
  }

  if (state.mode === "mahjong") {
    els.primaryCountLabel.textContent = "遊戲加碼剩餘";
    els.secondaryCountLabel.textContent = "畫臉條件剩餘";
    els.moneyCount.textContent = state.moneyBag.length;
    els.faceCount.textContent = state.faceBag.length;
    els.thirdCountLabel.textContent = "圖案池";
    els.patternCount.textContent = state.patternBag.length;
    return;
  }

  if (state.mode === "poker") {
    els.primaryCountLabel.textContent = "其他規則剩餘";
    els.secondaryCountLabel.textContent = "畫臉任務剩餘";
    els.moneyCount.textContent = state.pokerOtherBag.length;
    els.faceCount.textContent = state.pokerFaceBag.length;
    els.thirdCountLabel.textContent = "圖案池";
    els.patternCount.textContent = state.pokerPatternBag.length;
    return;
  }

  els.primaryCountLabel.textContent = "遊戲加碼剩餘";
  els.secondaryCountLabel.textContent = "畫臉條件剩餘";
  els.moneyCount.textContent = "不用";
  els.faceCount.textContent = "不用";
  els.thirdCountLabel.textContent = "圖形剩餘";
  els.patternCount.textContent = state.standalonePatternBag.length;
}

function popPanels() {
  document.querySelectorAll(".result-panel").forEach((panel) => {
    panel.classList.remove("pop");
    window.requestAnimationFrame(() => panel.classList.add("pop"));
  });
}

function renderMahjongDraw(moneyRule, faceRule, pattern, placement) {
  els.moneyTitle.textContent = moneyRule.title;
  els.moneyText.textContent = moneyRule.text;
  els.moneyEffect.textContent = moneyRule.money_effect;

  els.faceTitle.textContent = faceRule.title;
  els.faceCondition.textContent = `${faceRule.condition}，${faceRule.action}。`;
  els.facePattern.textContent = faceRule.fixed_pattern
    ? `指定圖案：${faceRule.fixed_pattern}`
    : `隨機圖案：${pattern.title}`;
  setPatternImage(els.mahjongPatternImage, els.mahjongPatternVisual, pattern.image, pattern.visual);
  els.mahjongPatternHint.textContent = `位置：${placement}｜${cleanFaceHint(pattern.draw_hint)}`;
  els.mahjongPatternVisual.closest(".mini-face").classList.remove("hand-surface");

  popPanels();
}

function renderPokerDraw(otherRule, faceRule, pattern, placement) {
  els.moneyTitle.textContent = otherRule.title;
  els.moneyText.textContent = otherRule.text;
  els.moneyEffect.textContent = getPokerRuleEffect(otherRule);

  els.faceTitle.textContent = faceRule.title;
  els.faceCondition.textContent = faceRule.text;
  els.facePattern.textContent = faceRule.use_random_pattern
    ? `隨機圖案：${pattern.title}`
    : `指定圖案：${faceRule.fixed_pattern}`;
  setPatternImage(els.mahjongPatternImage, els.mahjongPatternVisual, pattern.image, pattern.visual);
  els.mahjongPatternHint.textContent = `位置：${placement}｜${cleanFaceHint(pattern.draw_hint)}`;
  els.mahjongPatternVisual.closest(".mini-face").classList.remove("hand-surface");

  popPanels();
}

function renderStandalonePattern(pattern, placement) {
  setPatternImage(els.patternImage, els.patternVisual, pattern.image, pattern.visual);
  els.standalonePatternTitle.textContent = pattern.title;
  els.standalonePatternMeta.textContent = `${categoryNames[pattern.category] || pattern.category}｜位置：${placement}`;
  els.standalonePatternHint.textContent = cleanFaceHint(pattern.draw_hint);
  els.patternVisual.closest(".preview-face").classList.remove("hand-surface");
  popPanels();
}

function getPokerRuleEffect(rule) {
  if (rule.type === "safe") return "SAFE，不加減籌碼。";
  if (rule.type === "money") return "加減籌碼規則。";
  return "特殊局內規則。";
}

function getFixedPatternPattern(title) {
  const matches = state.patternData.patterns.filter((pattern) => {
    if (pattern.active === false) return false;
    const aliases = Array.isArray(pattern.aliases) ? pattern.aliases : [];
    return pattern.title === title || pattern.title.includes(title) || aliases.includes(title);
  });
  if (matches.length) {
    return matches[Math.floor(Math.random() * matches.length)];
  }

  const fixedPatternMap = {
    "一條 5 公分直線": {
      visual: "──",
      image: "assets/face-patterns/fixed-line-5cm.svg",
      draw_hint: "在指定位置畫一條清楚的短直線。"
    },
    "一條直線到臉部邊緣": {
      visual: "━",
      image: "assets/face-patterns/fixed-line-edge.svg",
      draw_hint: "從任一點畫一條直線延伸到臉部邊緣。"
    },
    "一隻豬頭": {
      visual: "豬",
      image: "assets/face-patterns/fixed-pig-head.svg",
      draw_hint: "畫圓臉、豬鼻子和兩個小耳朵。"
    },
    "一隻狗頭": {
      visual: "狗",
      image: "assets/face-patterns/fixed-dog-head.svg",
      draw_hint: "畫狗耳朵、鼻子和簡單嘴巴。"
    },
    "一隻貓貓": {
      visual: "貓",
      image: "assets/face-patterns/fixed-cat-head.svg",
      draw_hint: "畫貓耳朵、鼻子和鬍鬚。"
    },
    "777": {
      visual: "777",
      image: "assets/face-patterns/fixed-777.svg",
      draw_hint: "畫三個醒目的 7。"
    },
    "777 大暴走": {
      visual: "777",
      image: "assets/face-patterns/fixed-777.svg",
      draw_hint: "畫三個醒目的 7。"
    },
    "888": {
      visual: "888",
      image: "assets/face-patterns/fixed-888.svg",
      draw_hint: "畫三個醒目的 8。"
    },
    "888 發財砲": {
      visual: "888",
      image: "assets/face-patterns/fixed-888.svg",
      draw_hint: "畫三個醒目的 8。"
    },
    "999": {
      visual: "999",
      image: "assets/face-patterns/fixed-999.svg",
      draw_hint: "畫三個醒目的 9。"
    }
  };

  const fixedPattern = fixedPatternMap[title];
  return {
    title,
    visual: fixedPattern?.visual || title,
    image: fixedPattern?.image,
    draw_hint: fixedPattern?.draw_hint || "依指定內容，用單色筆畫簡單線條。"
  };
}

function drawMahjong() {
  const moneyRule = takeFromBag("moneyBag", state.mahjongData.money_rules);
  const faceRule = takeFromBag("faceBag", state.mahjongData.draw_pattern_policy.condition_rules);
  const pattern = faceRule.fixed_pattern
    ? getFixedPatternPattern(faceRule.fixed_pattern)
    : takeFromBag("patternBag", state.patternData.patterns);
  const placement = pickPlacement(pattern);

  renderMahjongDraw(moneyRule, faceRule, pattern, placement);
}

function drawPoker() {
  const otherRule = takeFromBag("pokerOtherBag", state.pokerOtherData.other_rules);
  const faceRule = takeFromBag("pokerFaceBag", state.pokerFaceData.face_task_rules);
  const pattern = faceRule.use_random_pattern
    ? takeFromBag("pokerPatternBag", state.patternData.patterns)
    : getFixedPatternPattern(faceRule.fixed_pattern);
  const placement = pickPlacement(pattern);

  renderPokerDraw(otherRule, faceRule, pattern, placement);
}

function drawStandalonePattern() {
  const pattern = takeFromBag("standalonePatternBag", state.patternData.patterns);
  const placement = pickPlacement(pattern);
  renderStandalonePattern(pattern, placement);
}

function draw() {
  if (!state.mahjongData || !state.pokerOtherData || !state.pokerFaceData || !state.patternData) return;
  els.drawButton.disabled = true;
  els.drawButton.textContent = "抽選中...";

  window.setTimeout(() => {
    if (state.mode === "mahjong") {
      drawMahjong();
    } else if (state.mode === "poker") {
      drawPoker();
    } else {
      drawStandalonePattern();
    }

    updateCounts();
    els.drawButton.disabled = false;
    els.drawButton.textContent = "再抽一次";
    saveAppState();
  }, 420);
}

function resetCurrentMode() {
  if (state.mode === "mahjong" || state.mode === "poker") {
    if (state.mode === "mahjong") {
      refillMahjongBags();
      els.moneyText.textContent = "已重置本輪抽選。";
      els.moneyEffect.textContent = "按下抽選開始。";
      els.faceCondition.textContent = "已重置畫臉條件。";
      els.facePattern.textContent = "如果沒有指定圖案，會自動從圖案池抽一個。";
    } else {
      refillPokerBags();
      els.moneyText.textContent = "已重置德州本輪抽選。";
      els.moneyEffect.textContent = "按下抽選開始。";
      els.faceCondition.textContent = "已重置德州畫臉任務。";
      els.facePattern.textContent = "隨機任務會從共用圖案池抽一個圖形。";
    }

    els.moneyTitle.textContent = "準備抽選";
    els.faceTitle.textContent = "準備抽選";
    els.mahjongPatternVisual.textContent = "?";
    setPatternImage(els.mahjongPatternImage, els.mahjongPatternVisual, null);
    els.mahjongPatternHint.textContent = "視意圖會顯示在這裡。";
    els.mahjongPatternVisual.closest(".mini-face").classList.remove("hand-surface");
    saveAppState();
    return;
  }

  refillStandalonePatternBag();
  els.patternVisual.textContent = "?";
  setPatternImage(els.patternImage, els.patternVisual, null);
  els.standalonePatternTitle.textContent = "準備抽選";
  els.standalonePatternMeta.textContent = `共 ${state.patternData.patterns.filter((pattern) => pattern.active !== false).length} 個圖形，一輪不重複。`;
  els.standalonePatternHint.textContent = "已重置圖形抽選。";
  els.patternVisual.closest(".preview-face").classList.remove("hand-surface");
  saveAppState();
}

function setMode(mode, options = {}) {
  const { persist = true, restore = true } = options;
  if (state.mode && state.mode !== mode) {
    saveCurrentUiSnapshot();
  }

  state.mode = mode;
  els.app.classList.add("has-mode");
  els.app.classList.toggle("pattern-mode", mode === "patterns");
  els.app.classList.toggle("poker-mode", mode === "poker");
  els.modeTabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.mode === mode));
  els.mahjongView.classList.toggle("active", mode === "mahjong" || mode === "poker");
  els.patternView.classList.toggle("active", mode === "patterns");
  updateModeCopy(mode);
  updateCounts();

  if (restore && state.uiSnapshots[mode]) {
    applyUiSnapshot(state.uiSnapshots[mode]);
    updateCounts();
  }

  if (persist) {
    saveAppState();
  }
}

function updateModeCopy(mode) {
  const copy = {
    mahjong: {
      eyebrow: "MAHJONG FACE DRAW",
      title: "今晚聽牌不聽話",
      cards: ["東", "發", "中"],
      button: "開始抽選",
      moneyLabel: "遊戲加碼",
      moneyTitle: "準備抽選",
      moneyText: "每次會抽出 1 個金錢、SAFE 或特殊局內規則。",
      moneyEffect: "按下抽選開始。",
      faceTitle: "準備抽選",
      faceCondition: "每次會抽出 1 個畫臉條件。",
      facePattern: "如果沒有指定圖案，會自動從圖案池抽一個。"
    },
    poker: {
      eyebrow: "POKER FACE DRAW",
      title: "今晚 All in 不回頭",
      cards: ["A♠", "K♥", "Q♦"],
      button: "開始抽選",
      moneyLabel: "其他規則",
      moneyTitle: "準備抽選",
      moneyText: "每次會抽出 1 個加減籌碼、SAFE 或特殊規則。",
      moneyEffect: "按下抽選開始。",
      faceTitle: "準備抽選",
      faceCondition: "每次會抽出 1 個德州畫臉任務。",
      facePattern: "隨機任務會從共用圖案池抽一個圖形。"
    },
    patterns: {
      button: "抽選圖形"
    }
  };

  if (mode === "patterns") {
    els.drawButton.textContent = copy.patterns.button;
    return;
  }

  const modeCopy = copy[mode];
  els.appEyebrow.textContent = modeCopy.eyebrow;
  els.appTitle.textContent = modeCopy.title;
  modeCopy.cards.forEach((card, index) => {
    els.heroCards[index].textContent = card;
  });
  els.primaryPanelLabel.textContent = modeCopy.moneyLabel;
  els.drawButton.textContent = modeCopy.button;
  els.moneyTitle.textContent = modeCopy.moneyTitle;
  els.moneyText.textContent = modeCopy.moneyText;
  els.moneyEffect.textContent = modeCopy.moneyEffect;
  els.faceTitle.textContent = modeCopy.faceTitle;
  els.faceCondition.textContent = modeCopy.faceCondition;
  els.facePattern.textContent = modeCopy.facePattern;
  els.mahjongPatternVisual.textContent = "?";
  setPatternImage(els.mahjongPatternImage, els.mahjongPatternVisual, null);
  els.mahjongPatternHint.textContent = "視意圖會顯示在這裡。";
  els.mahjongPatternVisual.closest(".mini-face").classList.remove("hand-surface");
}

async function loadJson(path) {
  try {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (fetchError) {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.overrideMimeType("application/json");
      request.open("GET", path, true);
      request.onload = () => {
        if (request.status === 0 || (request.status >= 200 && request.status < 300)) {
          try {
            resolve(JSON.parse(request.responseText));
          } catch (parseError) {
            reject(parseError);
          }
          return;
        }
        reject(new Error(`HTTP ${request.status}`));
      };
      request.onerror = () => reject(fetchError);
      request.send();
    });
  }
}

async function loadDataBundle(source) {
  const entries = await Promise.all(dataFiles.map(async (file) => {
    const path = source === "remote" ? getRemoteDataUrl(file.remote) : file.local;
    return [file.key, await loadJson(path)];
  }));
  return Object.fromEntries(entries);
}

async function loadDataVersion(source) {
  const path = source === "remote"
    ? getRemoteDataUrl(dataVersionFile.remote)
    : dataVersionFile.local;
  return loadJson(path);
}

async function updateDataFromRemote() {
  if (els.updateDataButton.disabled) return;
  const originalText = els.updateDataButton.textContent;
  let resultText = originalText;
  els.updateDataButton.disabled = true;
  els.updateDataButton.textContent = "更新中...";
  updateDataStatus("正在更新資料...");

  try {
    const remoteVersion = await loadDataVersion("remote");
    if (getVersionToken(remoteVersion) && getVersionToken(remoteVersion) === getVersionToken(state.dataVersion)) {
      updateDataStatus("已是最新版");
      resultText = "已是最新版";
      return;
    }

    const data = await loadDataBundle("remote");
    if (!isDataBundleValid(data)) {
      throw new Error("資料格式不完整");
    }

    const updatedAt = new Date().toISOString();
    saveCachedDataBundle(data, updatedAt, remoteVersion);
    applyDataBundle(data, { updatedAt, resetBags: true, dataVersion: remoteVersion });
    state.uiSnapshots = {};
    saveAppState();
    updateDataStatus("更新完成");
    resultText = "更新完成";
    window.setTimeout(() => updateDataStatus(), 1400);
  } catch (error) {
    updateDataStatus(`更新失敗：${error.message}`);
    resultText = "更新失敗";
  } finally {
    els.updateDataButton.disabled = false;
    els.updateDataButton.textContent = resultText;
    window.setTimeout(() => {
      els.updateDataButton.textContent = originalText;
    }, 1400);
  }
}

async function init() {
  try {
    const cached = readCachedDataBundle();
    if (cached) {
      applyDataBundle(cached.data, { updatedAt: cached.updatedAt, resetBags: true, dataVersion: cached.dataVersion });
    } else {
      const [localData, localVersion] = await Promise.all([
        loadDataBundle("local"),
        loadDataVersion("local")
      ]);
      applyDataBundle(localData, { resetBags: true, dataVersion: localVersion });
    }

    els.modeTabs.forEach((tab) => {
      tab.addEventListener("click", () => setMode(tab.dataset.mode));
    });
    els.backButton.addEventListener("click", () => showHome());
    els.updateDataButton.addEventListener("click", updateDataFromRemote);
    els.drawButton.addEventListener("click", draw);
    els.resetButton.addEventListener("click", resetCurrentMode);
    restoreAppState({ restoreMode: false });
    showHome({ persist: false });
    window.addEventListener("pagehide", saveAppState);
  } catch (error) {
    els.moneyTitle.textContent = "資料讀取失敗";
    els.moneyText.textContent = "JSON 資料讀取失敗，請重新開啟或重新安裝最新版。";
    els.moneyEffect.textContent = error.message;
    els.drawButton.disabled = true;
  }
}

init();
