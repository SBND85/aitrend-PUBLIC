const categories = ["product", "research", "devtools", "industry", "korea", "video"];
const categoryNames = {
  product: "제품/서비스",
  research: "모델/연구",
  devtools: "개발/도구",
  industry: "업계/비즈니스",
  korea: "국내",
  video: "영상",
};
const DAY = 86_400_000;
const $ = (selector) => document.querySelector(selector);
const list = $("#items");
const nav = $("#categories");
const dialog = $("#date-dialog");
const params = new URLSearchParams(location.search);
const escapeHtml = (value) => value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

let dates = [];
let date = params.get("date") || "";
let category = categories.includes(params.get("category")) ? params.get("category") : "all";
let data = null;
let displayed = [];
let loading = false;
let read = loadRead();

function kstDate(time) {
  return new Date(time + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function loadRead() {
  try {
    const parsed = JSON.parse(localStorage.getItem("aitrend-read") ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, timestamp]) => typeof timestamp === "number" && timestamp > Date.now() - 8 * DAY));
  } catch {
    return {};
  }
}
function dateLabel(value) {
  const start = Date.parse(`${value}T00:00:00+09:00`);
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "long" }).format(start);
}
function timeLabel(time) {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(time);
}
function relative(time) {
  const hours = Math.max(0, Math.floor((Date.now() - time) / 3_600_000));
  if (hours < 1) return "방금 전";
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}
function compact(value) {
  return new Intl.NumberFormat("ko-KR", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
function renderNav() {
  if (!nav.childElementCount) {
    nav.innerHTML = ["all", ...categories].map((key) => `<button class="chip" type="button" data-category="${key}">${key === "all" ? "전체" : categoryNames[key]}<span class="chip-count"></span></button>`).join("");
  }
  for (const button of nav.querySelectorAll("[data-category]")) {
    const key = button.dataset.category;
    button.classList.toggle("active", category === key);
    button.setAttribute("aria-pressed", String(category === key));
    const count = button.querySelector(".chip-count");
    count.textContent = data ? String(data.counts[key] ?? 0) : "";
  }
  $("#date-title").textContent = dates.includes(date) ? dateLabel(date) : "오늘의 AI 소식";
  $("#previous").disabled = !dates.length || dates.indexOf(date) >= dates.length - 1;
  $("#next").disabled = !dates.length || date === dates[0];
  document.title = dates.includes(date) ? `${dateLabel(date)} · AI 트렌드` : "AI 트렌드";
}
function card(item) {
  let href;
  try { href = new URL(item.url).href; } catch { return ""; }
  if (!/^https?:$/.test(new URL(href).protocol)) return "";
  const title = item.title;
  const thumb = item.kind === "video" && typeof item.thumbnail === "string" && /^https:\/\/(?:i\d*\.ytimg\.com|img\.youtube\.com)\//.test(item.thumbnail) ? item.thumbnail : "";
  return `<a class="card${read[item.id] ? " is-read" : ""}" data-id="${escapeHtml(item.id)}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
    <div class="card-meta"><span>${escapeHtml(item.source_name)}</span><span>·</span><time datetime="${new Date(item.published_at).toISOString()}">${relative(item.published_at)}</time><span class="badge">${categoryNames[item.category] || ""}</span>${item.sample ? '<span class="sample-pill">샘플</span>' : ""}</div>
    ${thumb ? `<img class="thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />` : ""}
    <h2>${escapeHtml(title)}</h2>
    ${item.kind === "video" && item.view_count != null ? `<p class="stats">조회수 ${compact(item.view_count)}${item.views_per_hour != null ? ` · 시간당 ${compact(item.views_per_hour)}` : ""}</p>` : ""}
    <div class="card-foot"><span>${read[item.id] ? "읽음" : ""}</span><span>원문 보기 ↗</span></div>
  </a>`;
}
function showNotice(text = "") {
  const notice = $("#notice");
  notice.hidden = !text;
  notice.textContent = text;
}
async function load(more = false) {
  loading = true;
  list.setAttribute("aria-busy", "true");
  $("#refresh").classList.add("loading");
  if (!more) {
    displayed = [];
    list.innerHTML = '<div class="card skeleton" aria-hidden="true"><i></i><i></i><i></i></div>';
    $("#count").textContent = "소식을 불러오는 중…";
  }
  const query = new URLSearchParams({ category });
  if (date) query.set("date", date);
  if (more && data?.nextCursor != null) query.set("cursor", String(data.nextCursor));
  try {
    const response = await fetch(`/api/items?${query}`);
    if (!response.ok) throw new Error("load failed");
    const result = await response.json();
    data = result;
    dates = result.dates;
    date = result.date;
    displayed = more ? [...displayed, ...result.items.filter((item) => !displayed.some((row) => row.id === item.id))] : result.items;
    list.innerHTML = displayed.map(card).join("") || `<div class="empty"><h2>이 날짜에는 소식이 없어요</h2><p>다른 날이나 다른 분류를 눌러 보세요.</p></div>`;
    $("#load-more").hidden = result.nextCursor == null;
    const unread = displayed.filter((item) => !read[item.id]).length;
    $("#count").textContent = `${result.sample ? "샘플" : "공개 피드"} · ${result.total}개 · 안 읽음 ${unread}`;
    const finished = result.lastRun?.finishedAt;
    $("#updated").textContent = finished ? `${kstDate(finished) === result.today ? "" : `${kstDate(finished).slice(5)} `}${timeLabel(finished)} 수집` : "샘플 소식";
    showNotice(result.sample ? "공개 피드에서 고른 샘플을 이번 주에 다시 배치해 보여 줘요. 최신 목록은 npm run collect 로 모을 수 있어요." : "");
    history.replaceState(null, "", `?${new URLSearchParams({ date, category })}`);
    renderNav();
  } catch {
    list.innerHTML = `<div class="empty"><h2>목록을 불러오지 못했어요</h2><p>서버가 켜져 있는지 확인하고 새로고침해 주세요.</p></div>`;
    $("#count").textContent = "목록을 불러오지 못했어요";
  } finally {
    loading = false;
    list.setAttribute("aria-busy", "false");
    $("#refresh").classList.remove("loading");
  }
}
nav.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button || button.dataset.category === category) return;
  category = button.dataset.category;
  data = null;
  void load();
});
$("#previous").addEventListener("click", () => {
  const next = dates[dates.indexOf(date) + 1];
  if (!next) return;
  date = next;
  void load();
});
$("#next").addEventListener("click", () => {
  const next = dates[dates.indexOf(date) - 1];
  if (!next) return;
  date = next;
  void load();
});
$("#refresh").addEventListener("click", () => void load());
$("#load-more").addEventListener("click", () => { if (!loading) void load(true); });
$("#choose-date").addEventListener("click", () => {
  $("#date-options").innerHTML = dates.map((value) => `<button class="day-option${value === date ? " selected" : ""}" type="button" data-date="${value}">${dateLabel(value)}<span>${value === kstDate(Date.now()) ? "오늘" : ""}</span></button>`).join("");
  dialog.showModal();
});
$("#close-date").addEventListener("click", () => dialog.close());
$("#date-options").addEventListener("click", (event) => {
  const button = event.target.closest("[data-date]");
  if (!button) return;
  dialog.close();
  date = button.dataset.date;
  void load();
});
list.addEventListener("click", (event) => {
  const cardEl = event.target.closest(".card[data-id]");
  if (!cardEl) return;
  read[cardEl.dataset.id] = Date.now();
  try { localStorage.setItem("aitrend-read", JSON.stringify(read)); } catch { /* The link still opens. */ }
  cardEl.classList.add("is-read");
});
list.addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement) event.target.remove();
}, true);
renderNav();
void load();
