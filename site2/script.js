const API_BASE = "http://100.117.243.13:3000";
const SITE_DATA_ENDPOINT = `${API_BASE}/site-data`;
const SITE_META_ENDPOINT = `${API_BASE}/site-meta`;
const DATA_SECTIONS = ["baseInfo", "timeline", "memories", "wishes", "guestbook"];

const DEFAULT_CONFIG = {
  coupleNames: "小明 & 小雨",
  partnerBirthday: "1999-08-18",
  confessionDate: "2020-05-20",
  dongdongBirthday: "2021-10-01",
  timeline: [
    { date: "2020-04-02", title: "第一次正式聊天", note: "从一句晚安开始，后来变成了每天都想说的话。" },
    { date: "2020-05-20", title: "勇敢表白", note: "那天心跳好快，但也好值得。" },
    { date: "2021-10-01", title: "我们在一起啦", note: "从这天起，生活有了我们这个单位。" },
    { date: "2022-07-16", title: "第一次旅行", note: "一起看海、看日落，也看见彼此更真实的样子。" },
    { date: "2024-01-01", title: "跨年约定", note: "希望每一年，都一起走过。" }
  ],
  memories: [
    { id: "m1", memoryDate: "2020-05-20T20:00:00.000Z", text: "第一次约会的咖啡店，紧张又甜。", imageData: "" },
    { id: "m2", memoryDate: "2020-06-11T19:30:00.000Z", text: "雨天共撑一把伞，鞋子都湿了也开心。", imageData: "" },
    { id: "m3", memoryDate: "2021-02-14T22:00:00.000Z", text: "看完电影后的夜路，牵手走了很久。", imageData: "" },
    { id: "m4", memoryDate: "2021-08-08T18:45:00.000Z", text: "一起做饭翻车现场，但很好吃。", imageData: "" },
    { id: "m5", memoryDate: "2022-07-16T17:20:00.000Z", text: "去海边吹风，拍了最喜欢的一张合照。", imageData: "" },
    { id: "m6", memoryDate: "2023-08-18T21:10:00.000Z", text: "生日那天你笑起来，像夏天的光。", imageData: "" }
  ],
  wishes: [
    "一起看一次流星雨",
    "每年拍一组纪念照",
    "解锁 10 座城市",
    "一起养一只小宠物",
    "写满 100 封小纸条"
  ],
  guestbook: [],
  letter:
    "谢谢你把普通的日子，过成了值得期待的样子。\n" +
    "未来会有忙碌、疲惫和不完美，但我会一直站在你这边。\n" +
    "希望我们把今天的认真，慢慢走成很久很久的答案。"
};

let CONFIG = normalizeConfig(DEFAULT_CONFIG);
let WISH_STATE = normalizeWishState([], CONFIG.wishes.length);
let lastSnapshot = "";
let lastUpdatedAt = "";
let sectionVersions = {};
let isSaving = false;

const DAY = 24 * 60 * 60 * 1000;
const MEMORY_DEFAULT_TIME = "20:00";

function buildMemoryId() {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeMemoryDateInput(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return new Date().toISOString();
  }

  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
  const withSeconds = normalized.length === 16 ? `${normalized}:00` : normalized;
  const parsed = new Date(withSeconds);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

function formatMemoryDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function normalizeMemoryId(value) {
  const id = String(value || "").trim();
  return id || "";
}

function formatMemoryDateInputValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function defaultMemoryDateInputValue() {
  const now = new Date();
  const [hour, minute] = MEMORY_DEFAULT_TIME.split(":").map((item) => Number(item));
  now.setHours(Number.isFinite(hour) ? hour : 20, Number.isFinite(minute) ? minute : 0, 0, 0);
  return formatMemoryDateInputValue(now.toISOString());
}

function parseDate(value) {
  return new Date(`${value}T00:00:00`);
}

function isValidDateString(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function diffDays(from, to) {
  return Math.ceil((to - from) / DAY);
}

function formatMonthDay(dateObj) {
  return `${dateObj.getMonth() + 1} 月 ${dateObj.getDate()} 日`;
}

function nextOccurrence(dateStr) {
  const source = parseDate(dateStr);
  const now = new Date();
  const candidate = new Date(now.getFullYear(), source.getMonth(), source.getDate());
  if (candidate < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    candidate.setFullYear(candidate.getFullYear() + 1);
  }
  return candidate;
}

function normalizeConfig(raw) {
  const safe = raw || {};
  const guestbookSource = Array.isArray(safe.guestbook) ? safe.guestbook : [];

  return {
    coupleNames: String(safe.coupleNames || DEFAULT_CONFIG.coupleNames),
    partnerBirthday: isValidDateString(safe.partnerBirthday) ? safe.partnerBirthday : DEFAULT_CONFIG.partnerBirthday,
    confessionDate: isValidDateString(safe.confessionDate) ? safe.confessionDate : DEFAULT_CONFIG.confessionDate,
    dongdongBirthday: isValidDateString(safe.dongdongBirthday)
      ? safe.dongdongBirthday
      : (isValidDateString(safe.togetherDate) ? safe.togetherDate : DEFAULT_CONFIG.dongdongBirthday),
    timeline: Array.isArray(safe.timeline) && safe.timeline.length
      ? safe.timeline.filter((item) => item && isValidDateString(item.date) && item.title && item.note)
      : DEFAULT_CONFIG.timeline,
    memories: Array.isArray(safe.memories) && safe.memories.length
      ? safe.memories
          .filter((item) => item && item.text)
          .map((item) => ({
            id: item.id ? String(item.id) : buildMemoryId(),
            memoryDate: normalizeMemoryDateInput(item.memoryDate || item.date),
            text: String(item.text),
            imageData: typeof item.imageData === "string" && item.imageData.trim() ? item.imageData : ""
          }))
      : DEFAULT_CONFIG.memories,
    wishes: Array.isArray(safe.wishes) && safe.wishes.length
      ? safe.wishes.map((item) => String(item)).filter(Boolean)
      : DEFAULT_CONFIG.wishes,
    guestbook: guestbookSource
      .filter((item) => item && item.message)
      .map((item) => ({
        name: String(item.name || "匿名"),
        message: String(item.message || "").slice(0, 200),
        createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString()
      }))
      .slice(-200),
    letter: String(safe.letter || DEFAULT_CONFIG.letter)
  };
}

function normalizeWishState(raw, expectedLength) {
  const source = Array.isArray(raw) ? raw : [];
  return Array.from({ length: expectedLength }, (_, index) => Boolean(source[index]));
}

function snapshotOf(config, wishState) {
  return JSON.stringify({ config, wishState });
}

async function requestSiteData(method, payload) {
  const response = await fetch(SITE_DATA_ENDPOINT, {
    method,
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: payload ? JSON.stringify(payload) : undefined
  });

  if (!response.ok) {
    let message = `API 请求失败: ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody && errorBody.message) {
        message = String(errorBody.message);
      }
    } catch (error) {
      // ignore parse errors
    }
    throw new Error(message);
  }

  return response.json();
}

async function requestSiteSection(section) {
  const response = await fetch(`${SITE_DATA_ENDPOINT}?section=${encodeURIComponent(section)}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Section 请求失败: ${response.status}`);
  }
  return response.json();
}

async function requestSiteMeta() {
  const response = await fetch(SITE_META_ENDPOINT, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Meta 请求失败: ${response.status}`);
  }
  return response.json();
}

function applySectionData(section, payload) {
  switch (section) {
    case "baseInfo":
      CONFIG = normalizeConfig({
        ...CONFIG,
        coupleNames: payload?.coupleNames,
        partnerBirthday: payload?.partnerBirthday,
        confessionDate: payload?.confessionDate,
        dongdongBirthday: payload?.dongdongBirthday,
        letter: payload?.letter,
        timeline: CONFIG.timeline,
        memories: CONFIG.memories,
        wishes: CONFIG.wishes,
        guestbook: CONFIG.guestbook
      });
      setBaseInfo();
      renderLetter();
      break;
    case "timeline":
      CONFIG = normalizeConfig({ ...CONFIG, timeline: payload });
      renderTimeline();
      break;
    case "memories":
      CONFIG = normalizeConfig({ ...CONFIG, memories: payload });
      renderMemories();
      break;
    case "wishes":
      CONFIG = normalizeConfig({ ...CONFIG, wishes: payload?.wishes });
      WISH_STATE = normalizeWishState(payload?.wishState, CONFIG.wishes.length);
      renderWishes();
      break;
    case "guestbook":
      CONFIG = normalizeConfig({ ...CONFIG, guestbook: payload });
      renderGuestbook();
      break;
    default:
      break;
  }
}

async function loadSiteData() {
  const data = await requestSiteData("GET");
  const nextConfig = normalizeConfig(data.config || DEFAULT_CONFIG);
  const nextWishState = normalizeWishState(data.wishState, nextConfig.wishes.length);

  CONFIG = nextConfig;
  WISH_STATE = nextWishState;
  lastSnapshot = snapshotOf(CONFIG, WISH_STATE);
  lastUpdatedAt = typeof data.updatedAt === "string" ? data.updatedAt : "";
  sectionVersions = data.versions || {};
}

async function saveSiteData(statusMessage) {
  const payload = { config: CONFIG, wishState: WISH_STATE };
  const data = await requestSiteData("PUT", payload);

  CONFIG = normalizeConfig(data.config || CONFIG);
  WISH_STATE = normalizeWishState(data.wishState, CONFIG.wishes.length);
  lastSnapshot = snapshotOf(CONFIG, WISH_STATE);
  lastUpdatedAt = typeof data.updatedAt === "string" ? data.updatedAt : lastUpdatedAt;
  sectionVersions = data.versions || sectionVersions;

  if (statusMessage) {
    setStatus(statusMessage);
  }
}

function setBaseInfo() {
  document.getElementById("coupleNames").textContent = CONFIG.coupleNames;

  const now = new Date();
  const confession = parseDate(CONFIG.confessionDate);
  const daysTogether = Math.max(0, Math.floor((now - confession) / DAY));
  document.getElementById("daysTogether").textContent = `${daysTogether} 天`;

  const events = [
    nextOccurrence(CONFIG.partnerBirthday),
    nextOccurrence(CONFIG.confessionDate),
    nextOccurrence(CONFIG.dongdongBirthday)
  ].sort((a, b) => a - b);

  const nearest = events[0];
  const left = Math.max(0, diffDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), nearest));
  document.getElementById("nextAnniversary").textContent = `${left} 天`;

  const birthdayObj = parseDate(CONFIG.partnerBirthday);
  const confessionObj = parseDate(CONFIG.confessionDate);
  const dongdongBirthdayObj = parseDate(CONFIG.dongdongBirthday);

  document.getElementById("birthdayLabel").textContent = formatMonthDay(birthdayObj);
  document.getElementById("confessionLabel").textContent = formatMonthDay(confessionObj);
  document.getElementById("dongdongBirthdayLabel").textContent = formatMonthDay(dongdongBirthdayObj);

  const baseDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const birthdayLeft = diffDays(baseDate, nextOccurrence(CONFIG.partnerBirthday));
  const confessionLeft = diffDays(baseDate, nextOccurrence(CONFIG.confessionDate));
  const dongdongBirthdayLeft = diffDays(baseDate, nextOccurrence(CONFIG.dongdongBirthday));

  document.getElementById("birthdayCountdown").textContent = `还有 ${birthdayLeft} 天`;
  document.getElementById("confessionCountdown").textContent = `还有 ${confessionLeft} 天`;
  document.getElementById("dongdongBirthdayCountdown").textContent = `还有 ${dongdongBirthdayLeft} 天`;
}

function renderTimeline() {
  const timeline = document.getElementById("timeline");
  timeline.innerHTML = "";

  CONFIG.timeline
    .slice()
    .sort((a, b) => parseDate(a.date) - parseDate(b.date))
    .forEach((item) => {
      const node = document.createElement("article");
      node.className = "timeline-item";
      node.innerHTML = `
        <p class="time">${item.date}</p>
        <h5>${item.title}</h5>
        <p>${item.note}</p>
      `;
      timeline.appendChild(node);
    });
}

function renderMemories() {
  const container = document.getElementById("memoryGrid");
  container.innerHTML = "";

  CONFIG.memories.forEach((item) => {
    const card = document.createElement("article");
    card.className = "memory-card";
    const visualStyle = item.imageData
      ? `background-image: url('${item.imageData}');`
      : "background-image: linear-gradient(135deg, #d97d54, #f5cb9f);";
    card.innerHTML = `
      <div class="memory-image" style="${visualStyle}"></div>
      <span class="memory-date">${formatMemoryDate(item.memoryDate)}</span>
      <p>${item.text}</p>
    `;
    container.appendChild(card);
  });
}

function renderWishes() {
  const list = document.getElementById("wishList");

  list.innerHTML = "";
  CONFIG.wishes.forEach((wish, index) => {
    const li = document.createElement("li");
    li.className = "wish-item";

    const checked = Boolean(WISH_STATE[index]);
    if (checked) {
      li.classList.add("done");
    }

    li.innerHTML = `
      <input type="checkbox" id="wish-${index}" ${checked ? "checked" : ""}>
      <label for="wish-${index}"><span>${wish}</span></label>
    `;

    li.querySelector("input").addEventListener("change", async (e) => {
      WISH_STATE[index] = e.target.checked;
      li.classList.toggle("done", e.target.checked);

      try {
        await saveSiteData("愿望进度已同步到服务器。");
      } catch (error) {
        setStatus("愿望同步失败，请检查 API 是否已启动。")
      }
    });

    list.appendChild(li);
  });
}

function formatGuestbookTime(isoText) {
  const date = new Date(isoText);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function renderGuestbook() {
  const list = document.getElementById("guestbookList");
  if (!list) {
    return;
  }

  list.innerHTML = "";
  const items = (CONFIG.guestbook || []).slice().reverse();

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "guestbook-empty";
    empty.textContent = "还没有留言，写下第一句吧。";
    list.appendChild(empty);
    return;
  }

  items.forEach((item) => {
    const node = document.createElement("article");
    node.className = "guestbook-item";

    const head = document.createElement("div");
    head.className = "guestbook-head";

    const name = document.createElement("span");
    name.className = "guestbook-name";
    name.textContent = item.name || "匿名";

    const time = document.createElement("span");
    time.className = "guestbook-time";
    time.textContent = formatGuestbookTime(item.createdAt);

    head.appendChild(name);
    head.appendChild(time);

    const message = document.createElement("p");
    message.textContent = item.message || "";

    node.appendChild(head);
    node.appendChild(message);
    list.appendChild(node);
  });
}

function renderLetter() {
  document.getElementById("loveLetter").textContent = CONFIG.letter;
}

function setupReveal() {
  const nodes = document.querySelectorAll(".reveal");
  const revealNode = (node) => {
    node.classList.add("visible");
  };

  if (!("IntersectionObserver" in window)) {
    nodes.forEach(revealNode);
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          revealNode(entry.target);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );

  nodes.forEach((node, idx) => {
    node.style.transitionDelay = `${Math.min(idx * 80, 360)}ms`;
    observer.observe(node);
  });

  // Fallback for mobile browsers where IntersectionObserver may not fire on first paint.
  requestAnimationFrame(() => {
    nodes.forEach((node) => {
      const rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        revealNode(node);
      }
    });
  });

  // Final safety net to avoid blank page if observer callbacks are missed.
  setTimeout(() => {
    nodes.forEach((node) => {
      if (!node.classList.contains("visible")) {
        revealNode(node);
      }
    });
  }, 1200);
}

function applyRender() {
  setBaseInfo();
  renderGuestbook();
  renderTimeline();
  renderMemories();
  renderWishes();
  renderLetter();
}

function createTimelineEditorRow(item) {
  const row = document.createElement("div");
  row.className = "timeline-editor-row";
  row.innerHTML = `
    <div class="timeline-editor-top">
      <input class="timeline-row-date" type="date" required>
      <span class="hint">时间线条目</span>
      <button type="button" class="ghost-btn timeline-row-delete">删除</button>
    </div>
    <input class="timeline-row-title" type="text" maxlength="40" placeholder="标题，例如：第一次旅行" required>
    <textarea class="timeline-row-note" rows="2" maxlength="240" placeholder="描述，例如：一起看海，吹了很久的风。" required></textarea>
  `;

  const dateInput = row.querySelector(".timeline-row-date");
  const titleInput = row.querySelector(".timeline-row-title");
  const noteInput = row.querySelector(".timeline-row-note");
  const deleteBtn = row.querySelector(".timeline-row-delete");

  const safe = item || {};
  dateInput.value = isValidDateString(safe.date) ? safe.date : new Date().toISOString().slice(0, 10);
  titleInput.value = String(safe.title || "");
  noteInput.value = String(safe.note || "");

  deleteBtn.addEventListener("click", () => {
    row.remove();
  });

  return row;
}

function renderTimelineEditorRows(items) {
  const list = document.getElementById("formTimelineList");
  if (!list) {
    return;
  }

  list.innerHTML = "";
  const source = Array.isArray(items) && items.length
    ? items
    : [{ date: new Date().toISOString().slice(0, 10), title: "", note: "" }];
  source.forEach((item) => {
    list.appendChild(createTimelineEditorRow(item));
  });
}

function readTimelineFromEditor() {
  const list = document.getElementById("formTimelineList");
  if (!list) {
    return [];
  }

  return Array.from(list.querySelectorAll(".timeline-editor-row"))
    .map((row) => {
      const date = String(row.querySelector(".timeline-row-date")?.value || "").trim();
      const title = String(row.querySelector(".timeline-row-title")?.value || "").trim();
      const note = String(row.querySelector(".timeline-row-note")?.value || "").trim();
      if (!date || !title || !note || !isValidDateString(date)) {
        return null;
      }
      return { date, title, note };
    })
    .filter(Boolean);
}

function createMemoryEditorRow(memory) {
  const row = document.createElement("div");
  row.className = "memory-editor-row";
  row.innerHTML = `
    <input class="memory-row-id" type="hidden">
    <div class="memory-editor-top">
      <input class="memory-row-date" type="datetime-local" required>
      <span class="hint memory-row-hint"></span>
      <button type="button" class="ghost-btn memory-row-delete">删除</button>
    </div>
    <input class="memory-row-text" type="text" maxlength="200" placeholder="例如：第一次约会看海" required>
  `;

  const idInput = row.querySelector(".memory-row-id");
  const dateInput = row.querySelector(".memory-row-date");
  const textInput = row.querySelector(".memory-row-text");
  const hint = row.querySelector(".memory-row-hint");
  const deleteBtn = row.querySelector(".memory-row-delete");

  const safeMemory = memory || {};
  idInput.value = normalizeMemoryId(safeMemory.id) || buildMemoryId();
  dateInput.value = formatMemoryDateInputValue(safeMemory.memoryDate) || defaultMemoryDateInputValue();
  textInput.value = String(safeMemory.text || "");
  hint.textContent = safeMemory.imageData ? "已绑定照片" : "未绑定照片";

  deleteBtn.addEventListener("click", () => {
    row.remove();
  });

  return row;
}

function renderMemoryEditorRows(memories) {
  const list = document.getElementById("formMemoriesList");
  if (!list) {
    return;
  }

  list.innerHTML = "";
  const source = Array.isArray(memories) && memories.length ? memories : [{ id: buildMemoryId(), memoryDate: new Date().toISOString(), text: "", imageData: "" }];
  source.forEach((item) => {
    list.appendChild(createMemoryEditorRow(item));
  });
}

function readMemoriesFromEditor(previousMemories = []) {
  const list = document.getElementById("formMemoriesList");
  if (!list) {
    return [];
  }

  const previousById = new Map();
  previousMemories.forEach((item) => {
    if (item && item.id) {
      previousById.set(item.id, item);
    }
  });

  return Array.from(list.querySelectorAll(".memory-editor-row"))
    .map((row) => {
      const rawId = row.querySelector(".memory-row-id")?.value;
      const id = normalizeMemoryId(rawId) || buildMemoryId();
      const rawDate = row.querySelector(".memory-row-date")?.value || "";
      const text = String(row.querySelector(".memory-row-text")?.value || "").trim();
      if (!text) {
        return null;
      }
      const previous = previousById.get(id);
      return {
        id,
        memoryDate: normalizeMemoryDateInput(rawDate),
        text,
        imageData: previous?.imageData || ""
      };
    })
    .filter(Boolean);
}

function wishesToText() {
  return CONFIG.wishes.join("\n");
}

function bigramsOf(text) {
  const normalized = String(text || "").trim();
  if (normalized.length < 2) {
    return normalized ? [normalized] : [];
  }

  const list = [];
  for (let i = 0; i < normalized.length - 1; i += 1) {
    list.push(normalized.slice(i, i + 2));
  }
  return list;
}

function textSimilarity(a, b) {
  const aBigrams = bigramsOf(a);
  const bBigrams = bigramsOf(b);
  if (!aBigrams.length && !bBigrams.length) {
    return 1;
  }
  if (!aBigrams.length || !bBigrams.length) {
    return 0;
  }

  const bMap = new Map();
  bBigrams.forEach((item) => {
    bMap.set(item, (bMap.get(item) || 0) + 1);
  });

  let overlap = 0;
  aBigrams.forEach((item) => {
    const count = bMap.get(item) || 0;
    if (count > 0) {
      overlap += 1;
      bMap.set(item, count - 1);
    }
  });

  return (2 * overlap) / (aBigrams.length + bBigrams.length);
}

function pickBestByText(targetText, candidates) {
  if (!candidates.length) {
    return null;
  }

  let best = candidates[0];
  let bestScore = textSimilarity(targetText, candidates[0].text || "");
  for (let i = 1; i < candidates.length; i += 1) {
    const score = textSimilarity(targetText, candidates[i].text || "");
    if (score > bestScore) {
      best = candidates[i];
      bestScore = score;
    }
  }
  return best;
}

function reconcileMemories(nextMemories, previousMemories) {
  const used = new Set();
  const previousById = new Map();
  previousMemories.forEach((item, idx) => {
    if (item.id) {
      previousById.set(item.id, { ...item, prevIndex: idx });
    }
  });

  return nextMemories.map((item, index) => {
    if (item.id && previousById.has(item.id)) {
      const exact = previousById.get(item.id);
      if (exact && !used.has(exact.prevIndex)) {
        used.add(exact.prevIndex);
        return {
          id: exact.id || item.id || buildMemoryId(),
          memoryDate: item.memoryDate,
          text: item.text,
          imageData: exact.imageData || ""
        };
      }
    }

    const sameDateCandidates = previousMemories
      .map((prev, prevIndex) => ({ ...prev, prevIndex }))
      .filter((prev) => !used.has(prev.prevIndex) && prev.memoryDate === item.memoryDate);

    let chosen = null;
    if (sameDateCandidates.length) {
      chosen = pickBestByText(item.text, sameDateCandidates);
    }

    if (!chosen) {
      const indexCandidate = previousMemories[index];
      if (indexCandidate && !used.has(index)) {
        chosen = { ...indexCandidate, prevIndex: index };
      }
    }

    if (!chosen) {
      const looseCandidates = previousMemories
        .map((prev, prevIndex) => ({ ...prev, prevIndex }))
        .filter((prev) => !used.has(prev.prevIndex));
      const loose = pickBestByText(item.text, looseCandidates);
      const score = loose ? textSimilarity(item.text, loose.text || "") : 0;
      if (loose && score >= 0.7) {
        chosen = loose;
      }
    }

    if (chosen) {
      used.add(chosen.prevIndex);
      return {
        id: item.id || chosen.id || buildMemoryId(),
        memoryDate: item.memoryDate,
        text: item.text,
        imageData: chosen.imageData || ""
      };
    }

    return {
      id: buildMemoryId(),
      memoryDate: item.memoryDate,
      text: item.text,
      imageData: ""
    };
  });
}

function parseMemoriesText(text, previousMemories = []) {
  const parsed = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("|").map((part) => part.trim());
      const hasDateAndText = parts.length >= 2;
      const datePart = hasDateAndText ? parts[0] : "";
      const textPart = hasDateAndText
        ? (parts.length >= 3 ? parts.slice(1, -1).join("|") : parts[1])
        : parts[0];
      const idPart = hasDateAndText && parts.length >= 3 ? normalizeMemoryId(parts[parts.length - 1]) : "";
      return {
        id: idPart,
        memoryDate: normalizeMemoryDateInput(datePart),
        text: textPart
      };
    })
    .filter((item) => item.text);

  return reconcileMemories(parsed, previousMemories);
}

function parseWishesText(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function fillEditorForm() {
  document.getElementById("formCoupleNames").value = CONFIG.coupleNames;
  document.getElementById("formPartnerBirthday").value = CONFIG.partnerBirthday;
  document.getElementById("formConfessionDate").value = CONFIG.confessionDate;
  document.getElementById("formDongdongBirthday").value = CONFIG.dongdongBirthday;
  renderTimelineEditorRows(CONFIG.timeline);
  renderMemoryEditorRows(CONFIG.memories);
  document.getElementById("formWishes").value = wishesToText();
  document.getElementById("formLetter").value = CONFIG.letter;
}

function setStatus(message) {
  document.getElementById("editorStatus").textContent = message;
}

function setGuestbookStatus(message) {
  const status = document.getElementById("guestbookStatus");
  if (status) {
    status.textContent = message;
  }
}

function setGuestbookSubmitting(saving) {
  const submitBtn = document.querySelector("#guestbookForm button[type='submit']");
  if (!submitBtn) {
    return;
  }
  submitBtn.disabled = saving;
  submitBtn.textContent = saving ? "发布中..." : "发布留言";
}

function setSavingState(saving) {
  isSaving = saving;
  const submitBtn = document.querySelector("#editorForm button[type='submit']");
  if (!submitBtn) {
    return;
  }
  submitBtn.disabled = saving;
  submitBtn.textContent = saving ? "保存中..." : "保存并更新页面";
}

function fileNameToTitle(name) {
  return String(name || "我们的回忆").replace(/\.[^.]+$/, "") || "我们的回忆";
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const source = String(reader.result || "");
      const image = new Image();

      image.onload = () => {
        const MAX_SIDE = 1200;
        const ratio = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * ratio));
        const height = Math.max(1, Math.round(image.height * ratio));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");

        if (!ctx) {
          resolve(source);
          return;
        }

        ctx.drawImage(image, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.75);
        resolve(compressed || source);
      };

      image.onerror = () => resolve(source);
      image.src = source;
    };
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.readAsDataURL(file);
  });
}

function openEditor() {
  fillEditorForm();
  document.getElementById("formMemoryImages").value = "";
  setStatus("");
  document.body.classList.add("editor-open");
  document.getElementById("editorOverlay").classList.add("open");
  const panel = document.getElementById("editorPanel");
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
}

function closeEditor() {
  document.body.classList.remove("editor-open");
  document.getElementById("editorOverlay").classList.remove("open");
  const panel = document.getElementById("editorPanel");
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
}

function setupEditor() {
  document.getElementById("openEditor").addEventListener("click", openEditor);
  document.getElementById("closeEditor").addEventListener("click", closeEditor);
  document.getElementById("editorOverlay").addEventListener("click", closeEditor);
  document.getElementById("addTimelineRow").addEventListener("click", () => {
    const list = document.getElementById("formTimelineList");
    if (!list) {
      return;
    }
    list.appendChild(createTimelineEditorRow({
      date: new Date().toISOString().slice(0, 10),
      title: "",
      note: ""
    }));
  });
  document.getElementById("addMemoryRow").addEventListener("click", () => {
    const list = document.getElementById("formMemoriesList");
    if (!list) {
      return;
    }
    list.appendChild(createMemoryEditorRow({
      id: buildMemoryId(),
      memoryDate: new Date().toISOString(),
      text: "",
      imageData: ""
    }));
  });
  document.getElementById("formMemoryImages").addEventListener("change", async (event) => {
    if (isSaving) {
      setStatus("正在保存中，请稍后再添加图片。");
      event.target.value = "";
      return;
    }

    const files = Array.from(event.target.files || []).filter((file) => file.type.startsWith("image/"));
    if (!files.length) {
      return;
    }

    const limitedFiles = files.slice(0, 6);
    const tooLarge = limitedFiles.find((file) => file.size > 8 * 1024 * 1024);
    if (tooLarge) {
      setStatus("单张图片请控制在 8MB 内。");
      event.target.value = "";
      return;
    }

    try {
      setStatus("正在压缩图片，请稍候...");
      const newMemories = [];
      for (const file of limitedFiles) {
        const imageData = await fileToDataURL(file);
        newMemories.push({
          id: buildMemoryId(),
          memoryDate: normalizeMemoryDateInput(`${new Date().toISOString().slice(0, 10)} ${MEMORY_DEFAULT_TIME}`),
          text: fileNameToTitle(file.name),
          imageData
        });
      }

      CONFIG.memories = [...CONFIG.memories, ...newMemories];
      fillEditorForm();
      applyRender();
      setStatus(`已添加 ${newMemories.length} 张照片，点击“保存并更新页面”即可同步。`);
    } catch (error) {
      setStatus("图片添加失败，请重试。");
    } finally {
      event.target.value = "";
    }
  });

  document.getElementById("editorForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const nextConfig = {
      coupleNames: document.getElementById("formCoupleNames").value.trim(),
      partnerBirthday: document.getElementById("formPartnerBirthday").value,
      confessionDate: document.getElementById("formConfessionDate").value,
      dongdongBirthday: document.getElementById("formDongdongBirthday").value,
      timeline: readTimelineFromEditor(),
      memories: readMemoriesFromEditor(CONFIG.memories),
      wishes: parseWishesText(document.getElementById("formWishes").value),
      guestbook: CONFIG.guestbook,
      letter: document.getElementById("formLetter").value.trim()
    };

    if (!nextConfig.coupleNames || !isValidDateString(nextConfig.partnerBirthday) || !isValidDateString(nextConfig.confessionDate) || !isValidDateString(nextConfig.dongdongBirthday)) {
      setStatus("请先完整填写名字和三个日期。");
      return;
    }

    if (!nextConfig.timeline.length || !nextConfig.memories.length || !nextConfig.wishes.length) {
      setStatus("时间线、回忆墙、愿望清单至少各保留 1 条。请检查输入格式。");
      return;
    }

    CONFIG = normalizeConfig(nextConfig);
    WISH_STATE = normalizeWishState(WISH_STATE, CONFIG.wishes.length);
    applyRender();

    try {
      setSavingState(true);
      setStatus("正在保存，请稍候...");
      await saveSiteData("保存成功，页面已更新，所有访问者将看到同一份数据。");
      setTimeout(closeEditor, 300);
    } catch (error) {
      setStatus(`同步失败：${error.message || "请稍后重试"}`);
    } finally {
      setSavingState(false);
    }
  });
}

function setupGuestbook() {
  const form = document.getElementById("guestbookForm");
  if (!form) {
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSaving) {
      setGuestbookStatus("正在保存内容，请稍后再留言。");
      return;
    }

    const nameInput = document.getElementById("guestbookName");
    const textInput = document.getElementById("guestbookText");
    const name = (nameInput?.value || "").trim().slice(0, 20) || "匿名";
    const message = (textInput?.value || "").trim().slice(0, 200);

    if (!message) {
      setGuestbookStatus("请先写点内容再发布。");
      return;
    }

    try {
      setGuestbookSubmitting(true);
      setGuestbookStatus("发布中...");

      const latest = await requestSiteData("GET");
      const latestConfig = normalizeConfig(latest.config || DEFAULT_CONFIG);
      const latestWishState = normalizeWishState(latest.wishState, latestConfig.wishes.length);

      latestConfig.guestbook = [...latestConfig.guestbook, {
        name,
        message,
        createdAt: new Date().toISOString()
      }].slice(-200);

      CONFIG = latestConfig;
      WISH_STATE = latestWishState;
      applyRender();

      await saveSiteData();
      setGuestbookStatus("留言已发布。");
      textInput.value = "";
    } catch (error) {
      setGuestbookStatus(`发布失败：${error.message || "请稍后重试"}`);
    } finally {
      setGuestbookSubmitting(false);
    }
  });
}

function setupAutoSync() {
  setInterval(async () => {
    if (document.body.classList.contains("editor-open")) {
      return;
    }

    try {
      const meta = await requestSiteMeta();
      const serverUpdatedAt = typeof meta.updatedAt === "string" ? meta.updatedAt : "";
      const serverVersions = meta.versions || {};
      const changedSections = DATA_SECTIONS.filter((section) => serverVersions[section] && serverVersions[section] !== sectionVersions[section]);

      if (!serverUpdatedAt || !changedSections.length) {
        return;
      }

      for (const section of changedSections) {
        const sectionResult = await requestSiteSection(section);
        applySectionData(section, sectionResult.data);
        sectionVersions[section] = sectionResult.version || serverVersions[section];
      }

      lastSnapshot = snapshotOf(CONFIG, WISH_STATE);
      lastUpdatedAt = serverUpdatedAt;
    } catch (error) {
      // Silent fail during polling.
    }
  }, 12000);
}

async function init() {
  try {
    await loadSiteData();
  } catch (error) {
    CONFIG = normalizeConfig(DEFAULT_CONFIG);
    WISH_STATE = normalizeWishState([], CONFIG.wishes.length);
    console.warn("API 未连接，临时使用默认数据渲染。", error);
  }

  applyRender();
  setupReveal();
  setupGuestbook();
  setupEditor();
  setupAutoSync();
}

init();
