const http = require("http");
const fs = require("fs/promises");
const path = require("path");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const MAX_BODY_SIZE = Number(process.env.MAX_BODY_SIZE_MB || 25) * 1024 * 1024;
const DATA_FILE = path.join(__dirname, "site-data.json");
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

function isValidDateString(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeConfig(raw) {
  const safe = raw || {};
  const guestbookSource = Array.isArray(safe.guestbook) ? safe.guestbook : [];
  const memorySource = Array.isArray(safe.memories) ? safe.memories : [];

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
    memories: memorySource.length
      ? memorySource
          .filter((item) => item && item.text)
          .map((item) => ({
            id: item.id ? String(item.id) : `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            memoryDate: (() => {
              const source = item.memoryDate || item.date || new Date().toISOString();
              const normalized = String(source).replace(" ", "T");
              const parsed = new Date(normalized);
              return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
            })(),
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

function defaultVersions(ts) {
  return {
    baseInfo: ts,
    timeline: ts,
    memories: ts,
    wishes: ts,
    guestbook: ts
  };
}

function normalizeVersions(raw, fallbackTs) {
  const safe = raw || {};
  const output = {};
  DATA_SECTIONS.forEach((key) => {
    output[key] = typeof safe[key] === "string" && safe[key] ? safe[key] : fallbackTs;
  });
  return output;
}

function sectionPayload(data, section) {
  const { config, wishState } = data;
  switch (section) {
    case "baseInfo":
      return {
        coupleNames: config.coupleNames,
        partnerBirthday: config.partnerBirthday,
        confessionDate: config.confessionDate,
        dongdongBirthday: config.dongdongBirthday,
        letter: config.letter
      };
    case "timeline":
      return config.timeline;
    case "memories":
      return config.memories;
    case "wishes":
      return {
        wishes: config.wishes,
        wishState
      };
    case "guestbook":
      return config.guestbook;
    default:
      return null;
  }
}

function jsonEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function buildSiteData(input, previousData) {
  const nowTs = new Date().toISOString();
  const config = normalizeConfig(input.config || DEFAULT_CONFIG);
  const wishState = normalizeWishState(input.wishState, config.wishes.length);

  if (!previousData) {
    const updatedAt = input.updatedAt || nowTs;
    return {
      config,
      wishState,
      updatedAt,
      versions: normalizeVersions(input.versions, updatedAt)
    };
  }

  const next = {
    config,
    wishState,
    updatedAt: previousData.updatedAt || nowTs,
    versions: normalizeVersions(previousData.versions, previousData.updatedAt || nowTs)
  };

  let changed = false;
  DATA_SECTIONS.forEach((section) => {
    const oldPayload = sectionPayload(previousData, section);
    const newPayload = sectionPayload(next, section);
    if (!jsonEqual(oldPayload, newPayload)) {
      changed = true;
      next.versions[section] = nowTs;
    }
  });

  if (changed) {
    next.updatedAt = nowTs;
  }

  return next;
}

function defaultSiteData() {
  return buildSiteData({
    config: DEFAULT_CONFIG,
    wishState: [],
    updatedAt: new Date().toISOString()
  });
}

async function readSiteData() {
  try {
    const text = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(text);
    const config = normalizeConfig(parsed.config || DEFAULT_CONFIG);
    const updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString();
    return {
      config,
      wishState: normalizeWishState(parsed.wishState, config.wishes.length),
      updatedAt,
      versions: normalizeVersions(parsed.versions, updatedAt)
    };
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn("读取数据文件失败，改用默认数据。", error);
    }

    const initial = defaultSiteData();
    await writeSiteData(initial);
    return initial;
  }
}

async function writeSiteData(data) {
  const safeData = buildSiteData(data);
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(DATA_FILE, `${JSON.stringify(safeData, null, 2)}\n`, "utf8");

  return safeData;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload));
}

function collectJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > MAX_BODY_SIZE) {
        const error = new Error(`请求体过大，当前最大 ${Math.floor(MAX_BODY_SIZE / 1024 / 1024)}MB`);
        error.statusCode = 413;
        reject(error);
        req.destroy();
      }
    });

    req.on("end", () => {
      if (!body.trim()) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("JSON 格式无效"));
      }
    });

    req.on("error", reject);
  });
}

async function start() {
  await readSiteData();

  const server = http.createServer(async (req, res) => {
    if (!req.url) {
      sendJson(res, 404, { message: "Not Found" });
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      res.end();
      return;
    }

    if (req.method === "GET" && url.pathname === "/health") {
      sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
      return;
    }

    if (req.method === "GET" && url.pathname === "/site-data") {
      const data = await readSiteData();
      const section = url.searchParams.get("section");
      if (section) {
        if (!DATA_SECTIONS.includes(section)) {
          sendJson(res, 400, { message: "section 参数无效" });
          return;
        }
        sendJson(res, 200, {
          section,
          version: data.versions[section],
          updatedAt: data.updatedAt,
          data: sectionPayload(data, section)
        });
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    if (req.method === "GET" && url.pathname === "/site-meta") {
      const data = await readSiteData();
      sendJson(res, 200, { updatedAt: data.updatedAt, versions: data.versions });
      return;
    }

    if (req.method === "PUT" && url.pathname === "/site-data") {
      try {
        const body = await collectJsonBody(req);
        const currentData = await readSiteData();
        const nextData = buildSiteData({
          config: body.config,
          wishState: body.wishState,
          updatedAt: new Date().toISOString()
        }, currentData);
        await writeSiteData(nextData);
        sendJson(res, 200, nextData);
      } catch (error) {
        sendJson(res, error.statusCode || 400, { message: error.message || "提交失败" });
      }
      return;
    }

    sendJson(res, 404, { message: "Not Found" });
  });

  server.listen(PORT, HOST, () => {
    console.log(`Love Memorial API running at http://${HOST}:${PORT}`);
  });
}

start().catch((error) => {
  console.error("API 启动失败", error);
  process.exit(1);
});
