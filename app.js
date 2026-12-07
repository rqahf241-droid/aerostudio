"use strict";

const byId = (id) => document.getElementById(id);
const config = window.AERO_CONFIG;
const remote = Boolean(config.supabaseUrl && config.publishableKey);
const demoKey = "aerostudio-demo-orders";
const site = byId("home");
const errorPage = byId("error");
const sea = byId("sea");
const sound = byId("sound");
const orderForm = byId("order-form");
const login = byId("login");
const promo = byId("promo");
let token = "";
let code = "";
let panelUnlocked = false;
let previousKey = 0;
let ordersVersion = 0;

const music = document.querySelector(".music");
let musicEnabled = true;
let pendingAutoplay = false;
try {
  musicEnabled = localStorage.getItem("aerostudio-music") !== "off";
} catch {
  // Playback still works when browser storage is unavailable.
}
sound.volume = 0.34;

function updateMusic() {
  music.setAttribute("aria-pressed", String(!sound.paused));
  byId("music-label").textContent = sound.paused ? "Включить музыку" : "Выключить музыку";
}

async function startMusic() {
  try {
    await sound.play();
    pendingAutoplay = false;
  } catch (error) {
    pendingAutoplay = musicEnabled && error.name === "NotAllowedError";
    updateMusic();
  }
}

function resumeOnInteraction(event) {
  if (pendingAutoplay && event.isTrusted && !music.contains(event.target)) startMusic();
}

music.addEventListener("click", () => {
  musicEnabled = sound.paused;
  pendingAutoplay = false;
  try {
    localStorage.setItem("aerostudio-music", musicEnabled ? "on" : "off");
  } catch {
    // The preference applies to this page even without storage.
  }
  if (musicEnabled) startMusic();
  else sound.pause();
});
sound.addEventListener("play", updateMusic);
sound.addEventListener("pause", updateMusic);
document.addEventListener("click", resumeOnInteraction);
document.addEventListener("keydown", resumeOnInteraction);
if (musicEnabled) startMusic();
else {
  sound.autoplay = false;
  sound.pause();
}

const bubble = byId("bubble");
let x = 0, y = 0, targetX = 0, targetY = 0, frame = 0;
let bubbleVisible = false;
function followPointer() {
  x += (targetX - x) * 0.16;
  y += (targetY - y) * 0.16;
  bubble.style.transform = "translate3d(" + x + "px," + y + "px,0)";
  frame = Math.hypot(targetX - x, targetY - y) > 0.3 ? requestAnimationFrame(followPointer) : 0;
}
document.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  targetX = event.clientX + 11;
  targetY = event.clientY + 13;
  if (!bubbleVisible) {
    x = targetX;
    y = targetY;
    bubbleVisible = true;
    bubble.style.opacity = "1";
  }
  if (!frame) frame = requestAnimationFrame(followPointer);
});
document.documentElement.addEventListener("pointerleave", () => {
  bubbleVisible = false;
  bubble.style.opacity = "0";
});

function showPage() {
  const hash = location.hash;
  if (hash === "#sea" && !panelUnlocked) {
    location.replace("#404");
    return;
  }
  const showError = hash === "#404";
  const showSea = hash === "#sea";
  if (!showSea && byId("terminal").open) byId("terminal").close();
  site.hidden = showError || showSea;
  errorPage.hidden = !showError;
  sea.hidden = !showSea;
  code = "";
  byId("touch-code").value = "";
  if (showError || showSea) window.scrollTo(0, 0);
  if (showSea) {
    sea.querySelector("a").focus({preventScroll:true});
    loadOrders();
  } else if (showError) {
    errorPage.querySelector("a").focus({preventScroll:true});
  }
  document.querySelectorAll(".top nav a").forEach((link) => {
    link.classList.toggle("selected", link.hash === (hash || "#home"));
  });
}
document.querySelector(".secret").addEventListener("click", () => { location.hash = "404"; });
document.querySelectorAll(".go-home").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    location.hash = "home";
    window.scrollTo(0, 0);
    document.querySelector(".secret").focus({preventScroll:true});
  });
});
function unlock(value) {
  if (value !== "123321") return;
  panelUnlocked = true;
  location.hash = "sea";
}
document.addEventListener("keydown", (event) => {
  if (errorPage.hidden || event.target === byId("touch-code") || event.repeat ||
      event.ctrlKey || event.metaKey || event.altKey || !/^\d$/.test(event.key)) return;
  const now = Date.now();
  if (now - previousKey > 4500) code = "";
  previousKey = now;
  code = (code + event.key).slice(-6);
  unlock(code);
});
byId("touch-code").addEventListener("input", (event) => unlock(event.target.value));

async function request(path, {method = "GET", data, auth = "", prefer} = {}) {
  const headers = {apikey: config.publishableKey};
  if (auth) headers.Authorization = "Bearer " + auth;
  if (data) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(config.supabaseUrl.replace(/\/$/, "") + path, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const error = new Error("Запрос завершился ошибкой");
    error.status = response.status;
    throw error;
  }
  return response.status === 204 || prefer === "return=minimal" ? null : response.json();
}

function demoOrders() {
  return JSON.parse(localStorage.getItem(demoKey) || "[]");
}

if (!remote) byId("order-status").textContent = "Демо: тестовые заявки сохраняются в этом браузере.";

orderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = byId("order-status");
  const button = orderForm.querySelector("button");
  const data = Object.fromEntries([...new FormData(orderForm)].map(([key, value]) => [key, value.trim()]));
  if (Object.values(data).some((value) => !value)) {
    status.textContent = "Заполните все три поля.";
    return;
  }
  button.disabled = true;
  status.textContent = "Сохраняю заявку…";
  try {
    if (remote) {
      await request("/rest/v1/aero_orders", {method:"POST", data, prefer:"return=minimal"});
      status.textContent = "Заявка отправлена!";
    } else {
      localStorage.setItem(demoKey, JSON.stringify([{...data, created_at:new Date().toISOString()}, ...demoOrders()]));
      status.textContent = "Тестовая заявка сохранена в этом браузере.";
    }
    orderForm.reset();
  } catch {
    status.textContent = "Не удалось сохранить заявку. Проверьте соединение и попробуйте ещё раз.";
  } finally {
    button.disabled = false;
  }
});

function renderOrders(rows) {
  const list = byId("orders");
  list.replaceChildren();
  for (const row of rows) {
    const article = document.createElement("article");
    article.className = "request";
    const title = document.createElement("h3");
    title.textContent = row.sender;
    const task = document.createElement("p");
    task.textContent = row.task;
    const contact = document.createElement("p");
    contact.textContent = "Связь: " + row.contact;
    const date = document.createElement("small");
    date.textContent = new Date(row.created_at).toLocaleString("ru-RU");
    article.append(title, task, contact, date);
    list.append(article);
  }
}

async function loadOrders() {
  const version = ++ordersVersion;
  const status = byId("orders-status");
  login.hidden = !remote || Boolean(token);
  byId("logout").hidden = !token;
  byId("refresh").hidden = remote && !token;
  renderOrders([]);
  if (remote && !token) {
    status.textContent = "Войди в аккаунт владельца, чтобы увидеть заявки.";
    return;
  }
  status.textContent = "Загрузка…";
  try {
    const rows = remote
      ? await request("/rest/v1/aero_orders?select=sender,task,contact,created_at&order=created_at.desc&limit=1000", {auth:token})
      : demoOrders();
    if (version !== ordersVersion) return;
    renderOrders(rows);
    status.textContent = remote ? (rows.length ? "Заявок: " + rows.length : "Заявок пока нет.")
      : (rows.length ? "Тестовые заявки из этого браузера." : "Тестовых заявок пока нет.");
  } catch (error) {
    if (version !== ordersVersion) return;
    if (error.status === 401) {
      token = "";
      await loadOrders();
      status.textContent = "Сеанс закончился. Войди снова.";
    } else {
      status.textContent = "Не удалось загрузить заявки.";
    }
  }
}

login.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = login.querySelector("button");
  const status = byId("orders-status");
  button.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(login));
    const session = await request("/auth/v1/token?grant_type=password", {method:"POST", data});
    token = session.access_token;
    login.reset();
    await loadOrders();
  } catch {
    status.textContent = "Не удалось войти. Проверь почту и пароль.";
  } finally {
    button.disabled = false;
  }
});
byId("logout").addEventListener("click", () => {
  token = "";
  loadOrders();
});
byId("refresh").addEventListener("click", loadOrders);

const terminal = byId("terminal");
const loading = byId("terminal-loading");
const stream = byId("terminal-stream");
const results = byId("terminal-results");
const terminalDuration = 12000;
let terminalTick;
let terminalFinish;
const logMessages = [
  "Подготовка локального каталога площадок",
  "Чтение рубрик ВКонтакте: удалённая работа, фриланс, город",
  "Подбор ссылок для Томска",
  "Добавление бирж и каталогов услуг",
  "Сортировка площадок по формату публикации",
  "Подготовка форматов: сообщество, карточка, отклик",
  "Загрузка редактора черновиков",
  "Подготовка ссылок для ручной проверки",
];

promo.addEventListener("click", () => {
  if (terminal.open) return;
  loading.hidden = false;
  results.hidden = true;
  byId("terminal-line").textContent = "";
  stream.textContent = "";
  terminal.showModal();
  const start = performance.now();
  let index = 0;

  function updateTerminal() {
    const elapsed = Math.min(terminalDuration, performance.now() - start);
    byId("terminal-progress").value = elapsed;
    byId("terminal-time").textContent = Math.ceil((terminalDuration - elapsed) / 1000) + " с";
    const timestamp = (elapsed / 1000).toFixed(2).padStart(5, "0");
    const message = logMessages[index % logMessages.length];
    stream.append(document.createTextNode("[" + timestamp + "] " + message + "\n"));
    index += 1;
    stream.scrollTop = stream.scrollHeight;
  }

  updateTerminal();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  terminalTick = setInterval(updateTerminal, reducedMotion ? 1000 : 150);
  terminalFinish = setTimeout(() => {
    clearInterval(terminalTick);
    loading.hidden = true;
    results.hidden = false;
    byId("terminal-line").textContent = "Подборка готова";
  }, terminalDuration);
});

byId("close-terminal").addEventListener("click", () => terminal.close());
terminal.addEventListener("close", () => {
  clearInterval(terminalTick);
  clearTimeout(terminalFinish);
});

const channelSearch = byId("channel-search");
const channelList = byId("channel-list");
const moreChannels = byId("more-channels");
const pageSize = 4;
let matchedChannels = [];
let shownChannels = 0;

function vkSearch(query) {
  return "https://vk.com/search?" + new URLSearchParams({"c[section]":"communities", "c[q]":query});
}

function webSearch(query) {
  return "https://www.google.com/search?" + new URLSearchParams({q:query});
}

function findChannels() {
  const values = new FormData(channelSearch);
  const city = values.get("city").trim();
  const topic = values.get("topic").trim() || "разработка сайтов";
  const scope = values.get("channel");
  const groups = [
    ["Работа удалённо", "ВКонтакте · поиск сообществ", vkSearch("работа удалённо " + topic)],
    [city ? city + " Подслушано" : "Городские сообщества", "ВКонтакте · местные группы", vkSearch(city ? city + " подслушано" : "городские сообщества")],
    ["Фриланс и веб-дизайн", "ВКонтакте · поиск групп по услуге", vkSearch("фриланс " + topic)],
    ["Каналы в Telegram", "Веб-поиск по публичным страницам Telegram", webSearch("site:t.me " + topic + " фриланс " + city)],
    ["Сообщества для бизнеса", "ВКонтакте · поиск потенциальной аудитории", vkSearch("малый бизнес " + city + " " + topic)],
    ["Тематические чаты", "Веб-поиск по публичным страницам Telegram", webSearch("site:t.me чат " + city + " " + topic)],
  ];
  const markets = [
    ["Kwork", "Биржа · карточка услуги", "https://kwork.ru/"],
    ["Авито Услуги", "Поиск объявлений по услуге и городу", "https://www.avito.ru/rossiya/predlozheniya_uslug?" + new URLSearchParams({q:[topic, city].filter(Boolean).join(" ")})],
    ["FL.ru", "Биржа · проекты и профиль исполнителя", "https://www.fl.ru/"],
    ["Freelance.ru", "Биржа · проекты и портфолио", "https://freelance.ru/"],
    ["Юду", "Сервис · задания для исполнителей", "https://youdo.com/"],
    ["Профи", "Каталог · анкета специалиста", "https://profi.ru/"],
  ];

  matchedChannels = scope === "groups" ? groups : scope === "markets" ? markets : [
    groups[0], groups[1], markets[0], groups[3], markets[1], groups[2],
    markets[2], groups[4], markets[3], groups[5], markets[4], markets[5],
  ];
  channelList.replaceChildren();
  shownChannels = 0;
  appendChannels();
}

function appendChannels(moveFocus = false) {
  const next = matchedChannels.slice(shownChannels, shownChannels + pageSize);
  let firstNewLink;
  for (const [name, description, href] of next) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.textContent = name + " ↗";
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const detail = document.createElement("small");
    detail.textContent = description;
    item.append(link, detail);
    channelList.append(item);
    firstNewLink ??= link;
  }
  shownChannels += next.length;
  byId("channel-count").textContent = "Показано " + shownChannels + " из " + matchedChannels.length;
  moreChannels.hidden = shownChannels >= matchedChannels.length;
  if (moveFocus && moreChannels.hidden) firstNewLink?.focus();
}

channelSearch.addEventListener("submit", (event) => {
  event.preventDefault();
  findChannels();
});
moreChannels.addEventListener("click", () => appendChannels(true));
findChannels();

const services = {
  business: {name:"сайт-визитку", detail:"разделы об услугах, примеры работ и контакты"},
  landing: {name:"лендинг", detail:"описание предложения, преимущества и форму заявки"},
  portfolio: {name:"сайт-портфолио", detail:"галерею, карточки проектов и контакты"},
};

byId("promo-draft").addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  const service = services[fields.get("service")];
  const audience = fields.get("audience").trim();
  const feature = fields.get("feature").trim();
  const offer = "разработаю " + service.name + (audience ? " — " + audience : "");
  const content = "Включу " + service.detail + ".";
  const extra = feature ? "\nДополнительно: " + feature : "";
  const templates = {
    community: "Здравствуйте! Я " + offer + ".\n\n" + content + extra +
      "\n\nЕсли вам нужен сайт, напишите мне в личные сообщения. Обсудим задачу, сроки и стоимость.",
    listing: "Разработка сайтов на заказ\n\nЯ " + offer + ". " + content + extra +
      "\n\nДля оценки стоимости пришлите описание задачи и желаемый срок.",
    reply: "Здравствуйте! Могу помочь с вашим проектом: " + offer + ".\n\n" + content + extra +
      "\n\nПодскажите, какие материалы уже готовы и к какой дате нужен сайт?",
  };
  byId("draft-text").value = templates[fields.get("format")];
  byId("copy-status").textContent = "";
  byId("draft-result").hidden = false;
  byId("draft-text").focus();
});

byId("copy-draft").addEventListener("click", async () => {
  const draft = byId("draft-text");
  try {
    await navigator.clipboard.writeText(draft.value);
    byId("copy-status").textContent = "Скопировано.";
  } catch {
    draft.focus();
    draft.select();
    byId("copy-status").textContent = "Черновик выделен. Скопируйте его с клавиатуры.";
  }
});

window.addEventListener("hashchange", showPage);
showPage();
