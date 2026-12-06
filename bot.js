// ҲТТЭ мурожатлар боти — доимий ишлайдиган сервер версияси.
// Node.js 18+ керак. Қўшимча кутубхона шарт эмас.
const http = require("http");
const fs = require("fs");
const path = require("path");

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHANNEL_ID = (process.env.CHANNEL_ID || "-1005620826616").trim();
const API_KEY = process.env.API_KEY || "";
const PORT = Number(process.env.PORT || 3000);
// Render ўзи RENDER_EXTERNAL_URL беради. Бўлса webhook режими, бўлмаса polling.
const PUBLIC_URL = (
  process.env.WEBHOOK_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  ""
).replace(/\/$/, "");
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const BOT_USERNAME = "@embsmubot";
const CHANNEL_TITLE = "ЭМБ мурожаатлар канали";

if (!BOT_TOKEN) {
  console.error("BOT_TOKEN ўрнатилмаган!");
  process.exit(1);
}

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;
fs.mkdirSync(DATA_DIR, { recursive: true });
const STATE_FILE = path.join(DATA_DIR, "state.json");
const APPEALS_FILE = path.join(DATA_DIR, "appeals.json");

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}
function writeJson(file, data) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

let state = readJson(STATE_FILE, { offset: 0 });
let appeals = readJson(APPEALS_FILE, []);

// ---------- Матнлар ----------
const OUR_REPLY =
  "✅ Мурожаатингиз қабул қилинди. Тез орада кўриб чиқилади ва носозлик бартараф этилади (иш вақти: 08:00–17:00).";
const AVTOYOL_REPLY =
  "ℹ️ Ушбу ҳудуд автойўл тасарруфига киради, автойўл ташкилотига мурожаат қилишингиз керак. Мурожаатингиз маълумот учун ЭМБ назорат каналига ҳам юборилди.";

const AVTOYOL_KEYWORDS = [
  "автойўл",
  "автойул",
  "avtoyo",
  "avtoyul",
  "трасса",
  "trassa",
  "магистрал",
  "magistral",
  "автомагистрал",
  "халқаро йўл",
  "xalqaro yo",
  "давлат аҳамият",
  "davlat ahamiyat",
  "республика аҳамият",
  "respublika ahamiyat",
  "вилоятлараро",
  "viloyatlararo",
  "шаҳарлараро",
  "shaharlararo",
  "м-39",
  "m-39",
  "m39",
  "м39",
  "а-373",
  "a-373",
  "a373",
  "а373",
  "4р",
  "4r",
  "4к",
  "4k",
  "довон",
  "dovon",
  "қамчиқ",
  "qamchiq",
  "ўш-тошкент",
  "osh-toshkent",
  "тошкент-ўш",
  "toshkent-osh",
  "бетонка",
  "betonka",
];

const DISTRICTS = [
  { k: ["андижон шаҳ", "andijon shah", "шаҳар"], l: "Андижон шаҳри" },
  { k: ["хонобод", "xonobod"], l: "Хонобод шаҳри" },
  { k: ["асака", "asaka"], l: "Асака тумани" },
  { k: ["шаҳрихон", "shahrixon"], l: "Шаҳрихон тумани" },
  { k: ["хўжаобод", "xo'jaobod", "xujaobod"], l: "Хўжаобод тумани" },
  { k: ["жалақудуқ", "jalaquduq"], l: "Жалақудуқ тумани" },
  { k: ["балиқчи", "baliqchi"], l: "Балиқчи тумани" },
  { k: ["бўстон", "bo'ston", "boston"], l: "Бўстон тумани" },
  { k: ["булоқбоши", "buloqboshi"], l: "Булоқбоши тумани" },
  { k: ["избоскан", "izboskan"], l: "Избоскан тумани" },
  { k: ["марҳамат", "marhamat"], l: "Марҳамат тумани" },
  { k: ["олтинкўл", "oltinko'l", "oltinkol"], l: "Олтинкўл тумани" },
  { k: ["пахтаобод", "paxtaobod"], l: "Пахтаобод тумани" },
  { k: ["қўрғонтепа", "qo'rg'ontepa", "qorgontepa"], l: "Қўрғонтепа тумани" },
  { k: ["улуғнор", "ulug'nor", "ulugnor"], l: "Улуғнор тумани" },
  { k: ["андижон туман", "andijon tuman"], l: "Андижон тумани" },
];

// ---------- Таҳлил функциялари ----------
function classifyTerritory(text) {
  const t = text.toLowerCase();
  return AVTOYOL_KEYWORDS.some((k) => t.includes(k))
    ? "АВТОЙЎЛ ҲУДУДИ"
    : "БИЗНИНГ ҲУДУД";
}
function detectDefect(text) {
  const t = text.toLowerCase();
  const has = (...w) => w.some((x) => t.includes(x));
  if (has("светофор", "svetofor", "маёқ", "чироқ", "chiroq"))
    return "Светофор / маёқ носозлиги";
  if (has("чизиқ", "chiziq", "зебра", "zebra", "разметка"))
    return "Ётиқ чизиқ ўчиб кетган";
  if (has("дарахт", "шох", "тўсил", "кўринмай", "ko'rinmay"))
    return "Белги кўриниши тўсилган";
  if (has("тўсиқ", "баррикада", "хавфли", "чуқур"))
    return "Йўл тўсиғи / хавфли участка";
  if (has("белги", "belgi", "знак", "znak", "синиб", "эгил", "тушиб"))
    return "Йўл белгиси шикастланган / йўқ";
  return "Бошқа носозлик";
}
function extractAddress(text) {
  const t = text.toLowerCase();
  let district = "Андижон шаҳри";
  for (const d of DISTRICTS)
    if (d.k.some((k) => t.includes(k))) {
      district = d.l;
      break;
    }
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let address = "";
  const explicit = lines.find((l) =>
    /^(манзил|manzil|кўча|ko'cha|kocha|жой|joy)\s*[:\-]/i.test(l)
  );
  if (explicit) address = explicit.replace(/^[^:\-]+[:\-]\s*/i, "").trim();
  else if (lines.length) address = lines[0].slice(0, 120);
  return { district, address: address || "Telegram орқали кўрсатилган манзил" };
}
const pad = (n) => String(n).padStart(2, "0");
function fmtDate(d) {
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad( d.getHours() )}:${pad(d.getMinutes())}`;
}
function senderName(user, chat) {
  const full = `${user?.first_name || chat?.first_name || ""} ${ user?.last_name || chat?.last_name || "" }`.trim();
  if (full) return full;
  if (user?.username) return `@${user.username}`;
  if (chat?.title) return chat.title;
  return `Фуқаро (ID: ${user?.id || chat?.id || "номаълум"})`;
}
function nextTicketNo() {
  const year = new Date().getFullYear();
  let max = 0;
  for (const a of appeals) {
    const m = String(a.ticketNo).match(new RegExp(`МР-${year}/(\\d+)`));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `МР-${year}/${String(max + 1).padStart(2, "0")}`;
}

// ---------- Telegram ----------
async function tg(method, body, timeoutMs = 15000) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok)
    throw new Error(`${method}: ${data?.description || res.status}`);
  return data.result;
}
async function send(chatId, text, replyTo) {
  try {
    const body = { chat_id: chatId, text };
    if (replyTo) body.reply_to_message_id = replyTo;
    return await tg("sendMessage", body);
  } catch (e) {
    console.error("sendMessage хато:", e.message);
    return null;
  }
}

const START_TEXT = [
  "👋 Ассалому алайкум!",
  `Бу «Андижон вилояти ИИБ ЖХХ ЙХХБ Эксплуатация монтаж бўлими» (ҲТТЭ ва ОДД) расмий мурожаатлар боти (${BOT_USERNAME}).`,
  "",
  "🕒 Иш вақти: 08:00–17:00",
  "",
  "📌 Мурожаат қолдириш тартиби:",
  "Йўл белгиси, светофор ёки ётиқ чизиқдаги носозлик ҳақида хабар бериш учун кўча / манзил ва муаммо тавсифини оддий хабар шаклида ёзиб юборинг.",
  "",
  "📋 Меню буйруқлари:",
  "• /start — Тизимни бошлаш ва маълумот",
  "• /status — Жорий ҳолат ва маълумотлар",
  "• /report — Мурожаат ёки носозлик юбориш",
  "• /help — Ёрдам ва алоқа",
].join("\n");

const REPORT_TEXT = [
  "📝 МУРОЖААТ ЁКИ НОСОЗЛИК ЮБОРИШ ТАРТИБИ",
  "",
  "Мурожаат юбориш учун қуйидаги маълумотларни оддий хабар қилиб ёзиб юборинг:",
  "1️⃣ Шаҳар / туман ва аниқ кўча (манзил) номини;",
  "2️⃣ Қандай носозлик эканини (светофор, йўл белгиси, ётиқ чизиқ ёки хавфли участка).",
  "",
  "📌 Тўғри мурожаат намуналари:",
  "• «Андижон шаҳри, Амир Темур шоҳ кўчаси 42-уй олдида 3.24 йўл белгиси эгилиб қолган»",
  "• «Навоий шоҳ кўчаси чорраҳасида светофор ишламаяпти»",
  "• «Хўжаобод тумани, А-373 автойўл четида огоҳлантирувчи белги шикастланган»",
  "",
  "✉️ Энди мурожаатингизни оддий матнли хабар сифатида юборинг — у автоматик ЭМБ назорат каналига узатилади ва рўйхатга олинади.",
].join("\n");

const HELP_TEXT = [
  "ℹ️ ЁРДАМ ВА АЛОҚА МАЪЛУМОТЛАРИ",
  "",
  "📋 Бот буйруқлари:",
  "• /start — Тизимни бошлаш ва маълумот",
  "• /status — Жорий ҳолат ва маълумотлар",
  "• /report — Мурожаат ёки носозлик юбориш",
  "• /help — Ёрдам ва алоқа",
  "",
  "📌 Мурожаат юбориш намунаси:",
  "«Андижон шаҳри, Бобур шоҳ кўчаси 15-мактаб олдида светофор ёки 3.24 йўл белгиси носоз»",
  "",
  "🕒 Иш вақти: 08:00–17:00",
  "🏢 Масъул ташкилот: Андижон вилояти ИИБ ЖХХ ЙХХБ Эксплуатация монтаж бўлими",
  `🤖 Бот: ${BOT_USERNAME}`,
].join("\n");

function statusText(msg) {
  const uid = msg.from ? String(msg.from.id) : "";
  const mine = appeals.filter(
    (a) =>
      (uid && a.telegramUserId === uid) ||
      a.telegramChatId === String(msg.chat.id)
  );
  const c = (s) => appeals.filter((a) => s.includes(a.status)).length;
  const lines = [
    "📊 ЖОРИЙ ҲОЛАТ ВА МАЪЛУМОТЛАР",
    "🟢 Тизим статуси: Фаол (24/7 қабул қилинади, кўриб чиқиш: 08:00–17:00)",
    "🏢 Бўлим: Андижон вилояти ИИБ ЖХХ ЙХХБ Эксплуатация монтаж бўлими",
    "",
    `📩 Мурожаатлар журнали (жами): ${appeals.length} та`,
    `• Янги: ${c(["Янги"])} та`,
    `• Ижрода / кўриб чиқилмоқда: ${c(["Ижрода", "Кўриб чиқилмоқда"])} та`,
    `• Бажарилди: ${c(["Бажарилди"])} та`,
  ];
  if (mine.length) {
    lines.push("", "👤 Сизнинг сўнгги мурожаатларингиз:");
    for (const a of mine.slice(0, 5))
      lines.push(
        `• ${a.ticketNo} — ${a.status} (${a.district}, ${a.address.slice( 0, 45 )})`
      );
  } else lines.push("", "👤 Сиз томондан ҳозирча мурожаат қайд этилмаган.");
  return lines.join("\n");
}

async function handleAppeal(upd, msg, rawText) {
  const chatId = String(msg.chat.id);
  if (
    appeals.some(
      (a) =>
        a.telegramUpdateId === upd.update_id ||
        (a.telegramChatId === chatId && a.telegramMessageId === msg.message_id)
    )
  )
    return;

  const territory = classifyTerritory(rawText);
  const defect = detectDefect(rawText);
  const { district, address } = extractAddress(rawText);
  const name = senderName(msg.from, msg.chat);
  const username = msg.from?.username || msg.chat.username;
  const senderId = String(msg.from?.id || msg.chat.id);
  const ticketNo = nextTicketNo();
  const date = msg.date ? new Date(msg.date * 1000) : new Date();
  const now = new Date().toISOString();

  const appeal = {
    id: `apl-tg-${upd.update_id}-${Date.now()}`,
    ticketNo,
    applicantName: name,
    applicantPhone: username ? `@${username}` : `TG ID: ${senderId}`,
    region: "Андижон вилояти",
    district,
    address,
    defectType: defect,
    description: rawText,
    status: territory === "АВТОЙЎЛ ҲУДУДИ" ? "Кўриб чиқилмоқда" : "Янги",
    resolutionNote:
      territory === "АВТОЙЎЛ ҲУДУДИ"
        ? "Автойўл тасарруфидаги ҳудуд. Фуқарога йўлланма берилди ва ЭМБ назорат каналига юборилди."
        : undefined,
    receivedAt: date.toISOString(),
    createdAt: now,
    updatedAt: now,
    source: "telegram",
    territoryTag: territory,
    telegramChatId: chatId,
    telegramUserId: senderId,
    telegramUsername: username,
    telegramMessageId: msg.message_id,
    telegramUpdateId: upd.update_id,
    forwardedToChannel: false,
  };
  // Аввал сақлаймиз — сервер ўчса ҳам мурожат йўқолмайди
  appeals.unshift(appeal);
  writeJson(APPEALS_FILE, appeals);

  const channelMsg = [
    `[${territory}] 📩 ЯНГИ МУРОЖААТ (${ticketNo})`,
    `📍 Манзил / Ҳудуд: ${district}, ${address}`,
    `🔧 Тоифа: ${defect}`,
    `📝 Мурожаат матни: ${rawText}`,
    `👤 Юборувчи: ${name} (${ username ? "@" + username : "username йўқ" } · ID: ${senderId} · Chat ID: ${chatId})`,
    `🕒 Сана-вақт: ${fmtDate(date)}`,
    `🤖 Манба: ${BOT_USERNAME}`,
  ].join("\n");

  const [ch, rep] = await Promise.all([
    send(CHANNEL_ID, channelMsg),
    send(
      chatId,
      territory === "БИЗНИНГ ҲУДУД" ? OUR_REPLY : AVTOYOL_REPLY,
      msg.message_id
    ),
  ]);
  if (ch) {
    appeal.forwardedToChannel = true;
    appeal.forwardedAt = new Date().toISOString();
  }
  if (rep) {
    appeal.replySentAt = new Date().toISOString();
    appeal.lastBotReply = rep.text;
  }
  writeJson(APPEALS_FILE, appeals);
  console.log(`[${ticketNo}] қабул қилинди, каналга: ${ch ? "ҳа" : "ЙЎҚ"}`);
}

async function handleUpdate(upd) {
  const msg = upd.message;
  if (!msg || msg.from?.is_bot || String(msg.chat.id) === CHANNEL_ID) return;
  const text = (msg.text || msg.caption || "").trim();
  if (!text) return;
  const first = text.split(/\s+/)[0];
  const cmd = first.split("@")[0].toLowerCase();
  const rest = text.slice(first.length).trim();
  const chatId = String(msg.chat.id);

  if (cmd === "/start")
    return void (await send(chatId, START_TEXT, msg.message_id));
  if (cmd === "/help")
    return void (await send(chatId, HELP_TEXT, msg.message_id));
  if (cmd === "/status")
    return void (await send(chatId, statusText(msg), msg.message_id));
  if (cmd === "/report" && !rest)
    return void (await send(chatId, REPORT_TEXT, msg.message_id));
  await handleAppeal(upd, msg, cmd === "/report" ? rest : text);
}

async function setupCommands() {
  try {
    await tg("setMyCommands", {
      commands: [
        { command: "start", description: "Тизимни бошлаш ва маълумот" },
        { command: "status", description: "Жорий ҳолат ва маълумотлар" },
        { command: "report", description: "Мурожаат ёки носозлик юбориш" },
        { command: "help", description: "Ёрдам ва алоқа" },
      ],
    });
  } catch (e) {
    console.error(e.message);
  }
}

async function pollLoop() {
  // Webhook ўрнатилган бўлса, getUpdates ишламайди — ўчириб қўямиз
  try {
    await tg("deleteWebhook", { drop_pending_updates: false });
  } catch (e) {
    console.error(e.message);
  }
  await setupCommands();
  console.log("Бот polling режимида ишга тушди...");
  for (;;) {
    try {
      const updates = await tg(
        "getUpdates",
        { offset: state.offset, timeout: 25, allowed_updates: ["message"] },
        35000
      );
      for (const upd of updates) {
        try {
          await handleUpdate(upd);
        } catch (e) {
          console.error("update хато:", e);
        }
        state.offset = upd.update_id + 1;
        writeJson(STATE_FILE, state);
      }
    } catch (e) {
      console.error("poll хато:", e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

// ---------- Сайт учун оддий API ----------
http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "x-api-key, content-type");
    res.setHeader("Access-Control-Allow-Methods", "GET, PATCH, OPTIONS");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    if (url.pathname === "/health") return res.writeHead(200).end("ok");

    // Telegram webhook: хабар келганда шу манзилга юборади (сервер ухлаган бўлса, уйғотади)
    if (url.pathname === "/webhook" && req.method === "POST") {
      if (
        !WEBHOOK_SECRET ||
        req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET
      )
        return res.writeHead(403).end("forbidden");
      let body = "";
      req.on("data", (c) => {
        body += c;
        if (body.length > 1e6) req.destroy();
      });
      req.on("end", async () => {
        try {
          await handleUpdate(JSON.parse(body));
          res.writeHead(200).end("ok");
        } catch (e) {
          console.error("webhook хато:", e);
          res.writeHead(500).end("error"); // Telegram хабарни қайта юборади
        }
      });
      return;
    }

    if (url.pathname === "/api/appeals" && req.method === "GET") {
      if (!API_KEY || req.headers["x-api-key"] !== API_KEY)
        return res.writeHead(401).end("unauthorized");
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify(appeals));
    }

    // Сайтда ҳолат ўзгарса (масалан "Бажарилди"), серверга ҳам ёзилади
    const m = url.pathname.match(/^\/api\/appeals\/([^/]+)$/);
    if (m && req.method === "PATCH") {
      if (!API_KEY || req.headers["x-api-key"] !== API_KEY)
        return res.writeHead(401).end("unauthorized");
      let body = "";
      req.on("data", (c) => {
        body += c;
        if (body.length > 1e5) req.destroy();
      });
      req.on("end", () => {
        try {
          const patch = JSON.parse(body);
          const a = appeals.find((x) => x.id === decodeURIComponent(m[1]));
          if (!a) return res.writeHead(404).end("not found");
          for (const k of ["status", "resolutionNote"])
            if (k in patch) a[k] = patch[k];
          a.updatedAt = new Date().toISOString();
          writeJson(APPEALS_FILE, appeals);
          res
            .writeHead(200, { "Content-Type": "application/json" })
            .end(JSON.stringify(a));
        } catch {
          res.writeHead(400).end("bad request");
        }
      });
      return;
    }
    res.writeHead(404).end("not found");
  })
  .listen(PORT, () => console.log(`API порт ${PORT} да`));

async function start() {
  if (PUBLIC_URL) {
    if (!WEBHOOK_SECRET) {
      console.error("WEBHOOK_SECRET ўрнатилмаган!");
      process.exit(1);
    }
    await setupCommands();
    await tg("setWebhook", {
      url: `${PUBLIC_URL}/webhook`,
      secret_token: WEBHOOK_SECRET,
      allowed_updates: ["message"],
      drop_pending_updates: false,
    });
    console.log(`Webhook режими: ${PUBLIC_URL}/webhook`);
  } else {
    pollLoop();
  }
}
start().catch((e) => {
  console.error(e);
  process.exit(1);
});
