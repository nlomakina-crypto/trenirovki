const KEY = "trenirovki-v1";
const WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function cloneSeed() {
  return JSON.parse(JSON.stringify(window.SEED));
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return cloneSeed();
    const d = JSON.parse(raw);
    if (!d.visits || !d.payments) return cloneSeed();
    d.writeoffs = d.writeoffs || [];
    d.measures = d.measures || [];
    d.notes = d.notes || [];
    return d;
  } catch (e) {
    return cloneSeed();
  }
}

function save(d) {
  localStorage.setItem(KEY, JSON.stringify(d));
}

let state = load();

function todayISO() {
  const t = new Date();
  const z = t.getTimezoneOffset() * 60000;
  return new Date(t - z).toISOString().slice(0, 10);
}

function parseDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function fmt(iso) {
  if (!iso) return "—";
  const dt = parseDay(iso);
  return `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${dt.getFullYear()}`;
}

function money(n) {
  return Number(n).toLocaleString("ru-RU") + " ₽";
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 1800);
}

function remaining() {
  const paid = state.payments.reduce((s, p) => s + Number(p.sessions || 0), 0);
  const done = state.visits.length;
  const off = state.writeoffs.reduce((s, p) => s + Number(p.sessions || 0), 0);
  return { paid, done, off, left: paid - done - off };
}

function thisMonthCount() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  return state.visits.filter((iso) => {
    const d = parseDay(iso);
    return d.getFullYear() === y && d.getMonth() === m;
  }).length;
}

function go(name) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("on"));
  document.getElementById("s-" + name).classList.add("on");
  document.querySelectorAll(".nav button").forEach((b) => {
    b.classList.toggle("on", b.dataset.go === name);
  });
  window.scrollTo(0, 0);
}

function setDefaultDates() {
  const t = todayISO();
  document.querySelectorAll('input[type="date"]').forEach((el) => {
    if (!el.value) el.value = t;
  });
}

function renderHome() {
  const { paid, done, off, left } = remaining();
  const last = state.visits.slice().sort()[state.visits.length - 1];
  const hero = document.getElementById("hero");
  hero.classList.toggle("low", left > 0 && left <= 4);
  hero.classList.toggle("empty", left <= 0);
  document.getElementById("left").textContent = left;
  document.getElementById("paidN").textContent = paid;
  document.getElementById("doneN").textContent = done;
  document.getElementById("offN").textContent = off;
  document.getElementById("monthN").textContent = thisMonthCount();
  document.getElementById("homeSub").textContent = last ? "последняя " + fmt(last) : "пока нет тренировок";
  const rub = state.payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  document.getElementById("heroHint").textContent =
    left <= 0 ? "пакет кончился — нужна оплата" : money(rub) + " оплачено всего";

  const btn = document.getElementById("addToday");
  const t = todayISO();
  btn.disabled = state.visits.includes(t);
  btn.textContent = state.visits.includes(t) ? "Сегодня уже отмечено" : "Отметить сегодня";

  const months = {};
  state.visits.forEach((iso) => {
    const d = parseDay(iso);
    const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    months[k] = (months[k] || 0) + 1;
  });
  const keys = Object.keys(months).sort().slice(-12);
  const max = Math.max(1, ...keys.map((k) => months[k]));
  const nowK = new Date().getFullYear() + "-" + String(new Date().getMonth() + 1).padStart(2, "0");
  document.getElementById("bars").innerHTML = keys
    .map((k) => {
      const h = Math.round((months[k] / max) * 72);
      const mm = Number(k.slice(5));
      return `<div class="col ${k === nowK ? "on" : ""}" style="height:${h}px" title="${k}: ${months[k]}"><span>${MONTHS[mm - 1]}</span></div>`;
    })
    .join("");

  const lastVisits = state.visits.slice().sort().reverse().slice(0, 5);
  document.getElementById("lastCard").innerHTML =
    "<h2>Последние</h2>" +
    (lastVisits.length
      ? lastVisits
          .map((iso) => {
            const d = parseDay(iso);
            return `<div class="item"><div>${fmt(iso)}<div class="meta">${WD[d.getDay()]}</div></div></div>`;
          })
          .join("")
      : '<div class="empty">Нет записей</div>');
}

function groupedVisits() {
  const map = {};
  state.visits.slice().sort().reverse().forEach((iso) => {
    const d = parseDay(iso);
    const k = d.getFullYear() + " " + MONTHS[d.getMonth()];
    (map[k] = map[k] || []).push(iso);
  });
  return map;
}

function renderVisits() {
  const map = groupedVisits();
  const keys = Object.keys(map);
  document.getElementById("visitList").innerHTML = keys.length
    ? keys
        .map((k) => {
          const rows = map[k]
            .map((iso) => {
              const d = parseDay(iso);
              return `<div class="item"><div>${fmt(iso)} <span class="wd">${WD[d.getDay()]}</span></div><button class="x" data-del-visit="${iso}" aria-label="Удалить">×</button></div>`;
            })
            .join("");
          return `<h2>${k} · ${map[k].length}</h2>${rows}`;
        })
        .join("")
    : '<div class="empty">Нет посещений</div>';
}

function renderPay() {
  const pays = state.payments.slice().sort((a, b) => b.date.localeCompare(a.date));
  document.getElementById("payList").innerHTML =
    "<h2>Оплаты</h2>" +
    (pays.length
      ? pays
          .map((p, i) => {
            const idx = state.payments.indexOf(p);
            return `<div class="item"><div>${fmt(p.date)}<div class="meta">${p.sessions} зан. ${p.comment ? "· " + p.comment : ""}</div></div><div class="right">${money(p.amount)} <button class="x" data-del-pay="${idx}">×</button></div></div>`;
          })
          .join("")
      : '<div class="empty">Нет оплат</div>');

  const offs = state.writeoffs.slice().sort((a, b) => b.date.localeCompare(a.date));
  document.getElementById("offList").innerHTML =
    "<h2>Списания</h2>" +
    (offs.length
      ? offs
          .map((p) => {
            const idx = state.writeoffs.indexOf(p);
            return `<div class="item"><div>${fmt(p.date)}<div class="meta">${p.comment || ""}</div></div><div class="right">−${p.sessions} <button class="x" data-del-off="${idx}">×</button></div></div>`;
          })
          .join("")
      : '<div class="empty">Нет списаний</div>');
}

function renderBody() {
  const ms = state.measures.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (ms.length >= 2) {
    const a = ms[0];
    const b = ms[ms.length - 1];
    const row = (name, k) => {
      const d = Number(b[k]) - Number(a[k]);
      const cls = d > 0 ? "plus" : d < 0 ? "minus" : "";
      const sign = d > 0 ? "+" : "";
      return `<div class="item"><div>${name}</div><div class="right">${b[k]} <span class="delta ${cls}">${sign}${d}</span></div></div>`;
    };
    document.getElementById("mDelta").innerHTML =
      `<h2>С первого замера</h2>${row("Ягодицы", "glutes")}${row("Бедро", "thigh")}${row("Талия", "waist")}${row("Живот", "belly")}`;
  } else {
    document.getElementById("mDelta").innerHTML = '<p class="muted">Нужно минимум два замера, чтобы увидеть изменение.</p>';
  }
  document.getElementById("mList").innerHTML =
    "<h2>История</h2>" +
    (ms.length
      ? ms
          .slice()
          .reverse()
          .map((m) => {
            const idx = state.measures.indexOf(m);
            return `<div class="item"><div>${fmt(m.date)}<div class="meta">яг ${m.glutes} · бедр ${m.thigh} · тал ${m.waist} · жив ${m.belly}</div></div><button class="x" data-del-m="${idx}">×</button></div>`;
          })
          .join("")
      : '<div class="empty">Нет замеров</div>');
}

function renderNotes() {
  const ns = state.notes.slice().sort((a, b) => b.from.localeCompare(a.from));
  document.getElementById("nList").innerHTML = ns.length
    ? ns
        .map((n) => {
          const idx = state.notes.indexOf(n);
          const period = n.to ? fmt(n.from) + " — " + fmt(n.to) : fmt(n.from);
          return `<div class="item"><div>${n.event}<div class="meta">${period}</div></div><button class="x" data-del-n="${idx}">×</button></div>`;
        })
        .join("")
    : '<div class="empty">Нет заметок</div>';
}

function renderAll() {
  setDefaultDates();
  renderHome();
  renderVisits();
  renderPay();
  renderBody();
  renderNotes();
}

document.getElementById("addToday").addEventListener("click", () => {
  const t = todayISO();
  if (state.visits.includes(t)) return;
  state.visits.push(t);
  save(state);
  renderAll();
  toast("Тренировка " + fmt(t));
});

document.getElementById("visitForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const iso = e.target.date.value;
  if (!iso) return;
  if (state.visits.includes(iso)) {
    toast("Эта дата уже есть");
    return;
  }
  state.visits.push(iso);
  save(state);
  renderAll();
  toast("Добавлено");
});

document.getElementById("payForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  state.payments.push({
    date: f.date.value,
    amount: Number(f.amount.value),
    sessions: Number(f.sessions.value),
    comment: f.comment.value.trim()
  });
  save(state);
  f.reset();
  renderAll();
  toast("Оплата сохранена");
});

document.getElementById("offForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  state.writeoffs.push({
    date: f.date.value,
    sessions: Number(f.sessions.value),
    comment: f.comment.value.trim()
  });
  save(state);
  f.reset();
  renderAll();
  toast("Списано");
});

document.getElementById("mForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  state.measures.push({
    date: f.date.value,
    glutes: Number(f.glutes.value),
    thigh: Number(f.thigh.value),
    waist: Number(f.waist.value),
    belly: Number(f.belly.value)
  });
  save(state);
  f.reset();
  renderAll();
  toast("Замер сохранён");
});

document.getElementById("nForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  state.notes.push({
    from: f.from.value,
    to: f.to.value || null,
    event: f.event.value.trim()
  });
  save(state);
  f.reset();
  renderAll();
  toast("Заметка добавлена");
});

document.body.addEventListener("click", (e) => {
  const t = e.target;
  if (t.dataset.go) go(t.dataset.go);
  if (t.dataset.delVisit) {
    state.visits = state.visits.filter((x) => x !== t.dataset.delVisit);
    save(state);
    renderAll();
  }
  if (t.dataset.delPay != null) {
    state.payments.splice(Number(t.dataset.delPay), 1);
    save(state);
    renderAll();
  }
  if (t.dataset.delOff != null) {
    state.writeoffs.splice(Number(t.dataset.delOff), 1);
    save(state);
    renderAll();
  }
  if (t.dataset.delM != null) {
    state.measures.splice(Number(t.dataset.delM), 1);
    save(state);
    renderAll();
  }
  if (t.dataset.delN != null) {
    state.notes.splice(Number(t.dataset.delN), 1);
    save(state);
    renderAll();
  }
});

document.getElementById("resetBtn").addEventListener("click", () => {
  if (!confirm("Вернуть данные как в исходной таблице? Новые записи с телефона пропадут.")) return;
  state = cloneSeed();
  save(state);
  renderAll();
  toast("Сброшено");
});

const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
if (!standalone) document.getElementById("installHint").hidden = false;

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

renderAll();
