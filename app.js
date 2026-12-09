/* DraftRoom — draft, scouting and brief for League coaches.
   No framework, no network calls. State lives in localStorage. */
(() => {
  "use strict";

  const ROLES = [
    { id: "top", label: "Top" },
    { id: "jgl", label: "Jungle" },
    { id: "mid", label: "Mid" },
    { id: "bot", label: "Bottom" },
    { id: "sup", label: "Support" },
  ];

  const CHAMPIONS = [
    ["Aatrox", "top"], ["Camille", "top"], ["Fiora", "top"], ["Gnar", "top"], ["Gwen", "top"],
    ["Jax", "top"], ["K'Sante", "top"], ["KSante", "top"], ["Renekton", "top"], ["Rumble", "top"],
    ["Sett", "top"], ["Ornn", "top"], ["Poppy", "top"], ["Gragas", "top"], ["Jayce", "top"],
    ["Amumu", "jgl"], ["Brand", "jgl"], ["Diana", "jgl"], ["Ivern", "jgl"], ["Jarvan IV", "jgl"],
    ["Kindred", "jgl"], ["Lee Sin", "jgl"], ["Lillia", "jgl"], ["Maokai", "jgl"], ["Nidalee", "jgl"],
    ["Nocturne", "jgl"], ["Sejuani", "jgl"], ["Vi", "jgl"], ["Viego", "jgl"], ["Xin Zhao", "jgl"],
    ["Ahri", "mid"], ["Akali", "mid"], ["Aurora", "mid"], ["Azir", "mid"], ["Corki", "mid"],
    ["Hwei", "mid"], ["Orianna", "mid"], ["Ryze", "mid"], ["Syndra", "mid"], ["Taliyah", "mid"],
    ["Tristana", "mid"], ["Vex", "mid"], ["Yone", "mid"], ["Ziggs", "mid"],
    ["Aphelios", "bot"], ["Ashe", "bot"], ["Caitlyn", "bot"], ["Ezreal", "bot"], ["Jinx", "bot"],
    ["Kai'Sa", "bot"], ["Kog'Maw", "bot"], ["Lucian", "bot"], ["Miss Fortune", "bot"], ["Nilah", "bot"],
    ["Sivir", "bot"], ["Varus", "bot"], ["Xayah", "bot"], ["Zeri", "bot"],
    ["Alistar", "sup"], ["Braum", "sup"], ["Karma", "sup"], ["Leona", "sup"], ["Lulu", "sup"],
    ["Milio", "sup"], ["Nami", "sup"], ["Nautilus", "sup"], ["Rakan", "sup"], ["Rell", "sup"],
    ["Renata Glasc", "sup"], ["Thresh", "sup"], ["Yuumi", "sup"],
  ].map(([n, r]) => ({ name: n, role: r }));

  const STORE = "draftroom.v2";
  const SLOT_MS = 30000;

  const blankGame = (sideForA) => ({
    picks: { blue: [], red: [] },
    bans: { blue: [], red: [] },
    sideForA,
    winner: null,
  });

  const defaultState = () => ({
    series: { a: "Cloud9 Academy", b: "Team B", format: 3, fearless: true, startSide: "blue", winCon: "mid", priority: "jgl" },
    games: [blankGame("blue")],
    scout: [],
    scoutSource: "sample",
    history: [],
  });

  let state = load();
  let active = { side: null, role: null, kind: "pick" };
  let timer = { left: SLOT_MS / 1000, running: false, id: null };

  /* ---------- persistence ---------- */
  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.games) || !parsed.games.length) return defaultState();
      return Object.assign(defaultState(), parsed);
    } catch {
      return defaultState();
    }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* private mode */ }
  }

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const currentGame = () => state.games[state.games.length - 1];
  const sideOf = (teamKey) => (teamKey === "a" ? currentGame().sideForA : currentGame().sideForA === "blue" ? "red" : "blue");
  const teamName = (side) => (sideOf("a") === side ? state.series.a : state.series.b);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const roleLabel = (id) => (ROLES.find((r) => r.id === id) || { label: id }).label;
  const pct = (x) => (x === null || x === undefined || Number.isNaN(x) ? "—" : `${Math.round(x * 100)}%`);

  function championsUsedInSeries() {
    const used = new Set();
    state.games.forEach((g, idx) => {
      const isCurrent = idx === state.games.length - 1;
      if (isCurrent && state.series.fearless === false) return;
      if (!isCurrent && state.series.fearless === false) return;
      ["blue", "red"].forEach((side) => {
        g.picks[side].forEach((p) => p.champ && used.add(p.champ));
        g.bans[side].forEach((c) => c && used.add(c));
      });
    });
    return used;
  }

  /* ---------- draft ---------- */
  function renderBoard() {
    const g = currentGame();
    $("#scoreLine").textContent = `${score("a")} – ${score("b")}`;
    $("#formatPill").textContent = `Bo${state.series.format}`;
    $("#fearlessPill").textContent = `Fearless: ${state.series.fearless ? "on" : "off"}`;
    $("#blueName").textContent = teamName("blue");
    $("#redName").textContent = teamName("red");

    ["blue", "red"].forEach((side) => {
      const slots = $("#" + side + "Slots");
      slots.innerHTML = ROLES.map((r) => {
        const found = g.picks[side].find((p) => p.role === r.id);
        const cls = found ? "slot filled" : "slot";
        const isActive = active.side === side && active.role === r.id && active.kind === "pick";
        return `<button class="${cls}${isActive ? " active" : ""}" data-side="${side}" data-role="${r.id}" data-kind="pick" title="${r.label}">
          <span class="role">${r.label}</span>
          <span class="champ">${found ? esc(found.champ) : "—"}</span>
        </button>`;
      }).join("");

      const bans = $("#" + side + "Bans");
      const banList = g.bans[side];
      let html = "";
      for (let i = 0; i < 5; i += 1) {
        if (banList[i]) {
          html += `<span class="ban">${esc(banList[i])}<button data-removeban="${side}:${i}" title="Remove ban">✕</button></span>`;
        } else {
          const isActive = active.side === side && active.kind === "ban" && active.banIndex === i;
          html += `<button class="champ" style="padding:3px 9px;font-size:12.5px${isActive ? ";outline:2px solid var(--gold)" : ""}" data-side="${side}" data-kind="ban" data-banindex="${i}">+ ban</button>`;
        }
      }
      bans.innerHTML = html;
    });
    renderChamps();
    $("#draftNote").textContent = active.side
      ? `Choosing ${active.kind === "ban" ? "a ban" : roleLabel(active.role)} for ${teamName(active.side)}.`
      : "Pick a slot to open the champion list.";
    save();
  }

  function renderChamps() {
    const q = ($("#champSearch").value || "").trim().toLowerCase();
    const used = championsUsedInSeries();
    const g = currentGame();
    const list = CHAMPIONS.filter((c) => {
      if (q && !(c.name.toLowerCase().includes(q) || c.role.includes(q))) return false;
      return true;
    }).sort((x, y) => x.name.localeCompare(y.name));

    $("#champGrid").innerHTML = list.map((c) => {
      const inGame = [...g.picks.blue, ...g.picks.red].some((p) => p.champ === c.name)
        || [...g.bans.blue, ...g.bans.red].some((b) => b === c.name);
      const locked = used.has(c.name) || inGame;
      return `<button class="champ${locked ? " used" : ""}" data-champ="${esc(c.name)}" ${locked ? "disabled" : ""}>
        ${esc(c.name)}<span class="tag">${roleLabel(c.role)}</span></button>`;
    }).join("") || `<p class="hint">No champion matches “${esc(q)}”.</p>`;

    $("#pickerHint").textContent = active.side
      ? `${active.kind === "ban" ? "Ban" : roleLabel(active.role)} · ${teamName(active.side)}`
      : "Choose a slot first. Greyed champions are already used in this series.";
  }

  function addPick(side, role, champ) {
    const g = currentGame();
    if (g.picks[side].some((p) => p.role === role)) return;
    g.picks[side].push({ role, champ });
    pushHistory({ type: "pick", side, role, champ });
    active = { side: null, role: null, kind: "pick" };
    resetTimer();
    renderBoard();
  }

  function addBan(side, index, champ) {
    const g = currentGame();
    if (g.bans[side][index]) return;
    g.bans[side][index] = champ;
    pushHistory({ type: "ban", side, index, champ });
    active = { side: null, role: null, kind: "pick" };
    renderBoard();
  }

  function pushHistory(entry) { state.history.push(entry); if (state.history.length > 200) state.history.shift(); }

  function undo() {
    const last = state.history.pop();
    if (!last) return;
    const g = currentGame();
    if (last.type === "pick") {
      g.picks[last.side] = g.picks[last.side].filter((p) => p.role !== last.role);
    } else if (last.type === "ban") {
      delete g.bans[last.side][last.index];
    }
    renderBoard();
  }

  function score(teamKey) {
    const side = sideOf(teamKey);
    return state.games.filter((g) => g.winner === side).length;
  }

  function nextGame() {
    const g = currentGame();
    if (!g.picks.blue.length && !g.picks.red.length) return;
    state.games.push(blankGame(g.sideForA === "blue" ? "red" : "blue"));
    state.history = [];
    active = { side: null, role: null, kind: "pick" };
    resetTimer();
    renderBoard();
  }

  /* ---------- timer ---------- */
  function renderTimer() {
    const el = $("#timer");
    el.textContent = String(timer.left).padStart(2, "0");
    el.classList.toggle("low", timer.left <= 5);
    $("#timerBtn").textContent = timer.running ? "Pause" : "Start";
  }
  function resetTimer() {
    stopTimer();
    timer.left = SLOT_MS / 1000;
    renderTimer();
  }
  function stopTimer() {
    timer.running = false;
    if (timer.id) clearInterval(timer.id);
    timer.id = null;
  }
  function toggleTimer() {
    if (timer.running) { stopTimer(); renderTimer(); return; }
    timer.running = true;
    timer.id = setInterval(() => {
      timer.left = Math.max(0, timer.left - 1);
      renderTimer();
      if (timer.left === 0) stopTimer();
    }, 1000);
    renderTimer();
  }

  /* ---------- scouting ---------- */
  const SAMPLE = `Team B,Kim Minjun,top,Gnar,W,blue,2026-11-28
Team B,Kim Minjun,top,K'Sante,L,red,2026-11-21
Team B,Park Jiho,jgl,Maokai,W,blue,2026-11-28
Team B,Park Jiho,jgl,Vi,L,red,2026-11-21
Team B,Lee Seoyeon,mid,Azir,W,blue,2026-11-28
Team B,Lee Seoyeon,mid,Hwei,L,red,2026-11-21
Team B,Choi Hyeon,bot,Varus,W,blue,2026-11-28
Team B,Choi Hyeon,bot,Aphelios,L,red,2026-11-21
Team B,Jung Arin,sup,Rell,W,blue,2026-11-28
Team B,Jung Arin,sup,Nautilus,L,red,2026-11-21
Team B,Park Jiho,jgl,Maokai,W,blue,2026-11-14
Team B,Lee Seoyeon,mid,Syndra,W,blue,2026-11-14
Team B,Choi Hyeon,bot,Sivir,W,blue,2026-11-14
Team B,Kim Minjun,top,Jax,L,red,2026-11-07
Team B,Park Jiho,jgl,Lillia,L,red,2026-11-07
Team B,Lee Seoyeon,mid,Orianna,L,red,2026-11-07
Team B,Choi Hyeon,bot,Zeri,L,red,2026-11-07
Team B,Jung Arin,sup,Lulu,L,red,2026-11-07
Team B,Kim Minjun,top,Renekton,W,blue,2026-10-30
Team B,Park Jiho,jgl,Sejuani,W,blue,2026-10-30`;

  function parseScout(text) {
    const rows = [];
    text.split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t || t.toLowerCase().startsWith("team,")) return;
      const parts = t.split(",").map((p) => p.trim());
      if (parts.length < 5) return;
      const [team, player, role, champion, result, side, date] = parts;
      const r = (result || "").toUpperCase().startsWith("W") ? "W" : "L";
      rows.push({ team, player, role: role.toLowerCase(), champion, result: r, side: (side || "").toLowerCase(), date: date || "" });
    });
    return rows;
  }

  function scoutRows() {
    const onlyOpp = $("#onlyOpp").checked;
    const opponent = state.series.b;
    return state.scout.filter((r) => (onlyOpp ? r.team === opponent : true));
  }

  function renderScout() {
    const rows = scoutRows();
    const games = new Set(rows.map((r) => `${r.team}|${r.date}`));
    const wins = new Set(rows.filter((r) => r.result === "W").map((r) => `${r.team}|${r.date}`));
    const players = new Set(rows.map((r) => r.player));
    $("#oppName").textContent = state.series.b;

    $("#scoutKpi").innerHTML = rows.length
      ? `<div><b>${games.size}</b><span>games read</span></div>
         <div><b>${pct(wins.size / games.size)}</b><span>win rate</span></div>
         <div><b>${players.size}</b><span>players tracked</span></div>
         <div><b>${new Set(rows.map((r) => r.champion)).size}</b><span>champions seen</span></div>`
      : `<div><b>0</b><span>no data</span></div>`;

    const byChamp = new Map();
    rows.forEach((r) => {
      const k = r.champion;
      if (!byChamp.has(k)) byChamp.set(k, { champion: k, role: r.role, games: 0, wins: 0 });
      const e = byChamp.get(k);
      e.games += 1; if (r.result === "W") e.wins += 1;
    });
    const total = games.size || 1;
    const bans = [...byChamp.values()]
      .map((e) => ({ ...e, presence: e.games / total, wr: e.wins / Math.max(1, e.games) }))
      .sort((x, y) => y.games - x.games || y.wr - x.wr)
      .slice(0, 6);

    $("#banTable").innerHTML = bans.length
      ? bans.map((b) => {
          const read = b.presence >= 0.6 ? "must answer" : b.presence >= 0.3 ? "contested" : "low priority";
          const cls = b.presence >= 0.6 ? "bad" : b.presence >= 0.3 ? "warn" : "neutral";
          return `<tr><td><strong>${esc(b.champion)}</strong></td><td>${esc(roleLabel(b.role))}</td>
            <td class="num">${Math.round(b.presence * 100)}%</td><td class="num">${pct(b.wr)}</td>
            <td><span class="tag ${cls}">${read}</span></td></tr>`;
        }).join("")
      : `<tr><td colspan="5" class="empty">No matches imported yet.</td></tr>`;

    const byPlayer = new Map();
    rows.forEach((r) => {
      if (!byPlayer.has(r.player)) byPlayer.set(r.player, { player: r.player, role: r.role, champs: new Map(), games: 0 });
      const e = byPlayer.get(r.player);
      e.games += 1;
      if (!e.champs.has(r.champion)) e.champs.set(r.champion, { g: 0, w: 0 });
      const c = e.champs.get(r.champion);
      c.g += 1; if (r.result === "W") c.w += 1;
    });

    $("#poolTable").innerHTML = byPlayer.size
      ? [...byPlayer.values()].map((p) => {
          const pool = [...p.champs.entries()]
            .sort((x, y) => y[1].g - x[1].g)
            .map(([name, s]) => `${esc(name)} (${s.g} · ${pct(s.w / s.g)})`)
            .join(" · ");
          return `<tr><td><strong>${esc(p.player)}</strong></td><td>${esc(roleLabel(p.role))}</td><td>${pool}</td><td class="num">${p.games}</td></tr>`;
        }).join("")
      : `<tr><td colspan="4" class="empty">No matches imported yet.</td></tr>`;

    save();
  }

  /* ---------- plan ---------- */
  function planRows() {
    const { winCon, priority } = state.series;
    const lane = roleLabel(priority);
    const early = winCon === "early";
    const late = winCon === "late";
    return [
      ["-1:30", "Invade setup", early ? `Five-man invade on the ${lane.toLowerCase()} side; ward their buff and force a flash.` : `Defensive wards on both river entrances; no invade unless the ${lane.toLowerCase()} matchup is winning.`],
      ["3:30", "First crab", `Jungle paths toward the ${lane.toLowerCase()} side; crab control decides who moves first.`],
      ["5:00", "First dragon", early ? "Take it if the bot lane has priority; otherwise trade herald." : "Only contest with lane priority; a lost fight here costs more than the drake."],
      ["8:00", "Void grubs", late ? "Trade grubs for top-side farm and a reset." : `Group with ${lane.toLowerCase()} priority; grubs open the first tower.`],
      ["11:00", "Second dragon", "Reset before the spawn, not after it; arrive with vision already placed."],
      ["14:00", "First tower", `Convert the ${lane.toLowerCase()} lead into plates; move the wave before the objective.`],
      ["20:00", "Baron vision", "Two wards deep, one control ward on the pit; never start without a pick."],
      ["24:00", "Soul point", "Force the dragon fight only if our ultimates are up."],
      ["28:00", "Baron", late ? "Bait at Baron, do not start it; scale wins the 5v5." : "Start Baron after a pick or a won skirmish on the mid wave."],
      ["32:00", "Closing", "Slow-push two lanes, elder control, and end on the wave that pulls their jungler."],
    ];
  }

  function renderPlan() {
    $("#planTable").innerHTML = planRows().map(([t, o, a]) => `<tr><td class="num">${esc(t)}</td><td><strong>${esc(o)}</strong></td><td>${esc(a)}</td></tr>`).join("");
  }

  /* ---------- brief ---------- */
  function buildBrief() {
    const rows = scoutRows();
    const byChamp = new Map();
    const games = new Set(rows.map((r) => `${r.team}|${r.date}`));
    rows.forEach((r) => {
      if (!byChamp.has(r.champion)) byChamp.set(r.champion, { n: 0, w: 0 });
      const e = byChamp.get(r.champion); e.n += 1; if (r.result === "W") e.w += 1;
    });
    const bans = [...byChamp.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5);
    const g = currentGame();
    const draftLine = (side) => g.picks[side].length
      ? g.picks[side].map((p) => `${roleLabel(p.role)} ${p.champ}`).join(", ")
      : "not drafted yet";
    const plan = planRows().map(([t, o, a]) => `- **${t} ${o}** — ${a}`).join("\n");

    return `# Scouting brief — ${state.series.a} vs ${state.series.b}

**Series:** Bo${state.series.format} · Fearless ${state.series.fearless ? "on" : "off"} · our first side ${state.series.startSide}
**Plan:** ${$("#winCon").selectedOptions[0].textContent} · priority ${roleLabel(state.series.priority)}
**Scouting sample:** ${games.size} games, ${new Set(rows.map((r) => r.player)).size} players

## Ban priority
${bans.length ? bans.map(([n, s], i) => `${i + 1}. **${n}** — ${s.n} picks, ${Math.round((s.w / s.n) * 100)}% win rate`).join("\n") : "_No matches imported._"}

## Opponent comfort
${[...new Set(rows.map((r) => r.player))].map((p) => {
  const list = rows.filter((r) => r.player === p);
  const role = roleLabel(list[0].role);
  const champs = [...new Set(list.map((r) => r.champion))].slice(0, 4).join(", ");
  return `- **${p}** (${role}) — ${champs}`;
}).join("\n") || "_No matches imported._"}

## Draft so far (game ${state.games.length})
- Our side: ${draftLine(sideOf("a"))}
- Their side: ${draftLine(sideOf("b"))}

## Objective plan
${plan}

---
DraftRoom · generated locally, no data leaves the browser.`;
  }

  function renderBrief() {
    const md = buildBrief();
    const html = md
      .replace(/^# (.*)$/gm, "<h1>$1</h1>")
      .replace(/^## (.*)$/gm, "<h3>$1</h3>")
      .replace(/^---$/gm, "<hr/>")
      .replace(/^\d+\. \*\*(.*?)\*\* — (.*)$/gm, "<li><strong>$1</strong> — $2</li>")
      .replace(/^- \*\*(.*?)\*\* — (.*)$/gm, "<li><strong>$1</strong> — $2</li>")
      .replace(/^- (.*)$/gm, "<li>$1</li>")
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/_No matches imported\._/g, "<em>No matches imported.</em>")
      .replace(/\n{2,}/g, "</p><p>")
      .replace(/^(?!<)/gm, "<p>");
    $("#briefBody").innerHTML = html.replace(/<p><li>/g, "<ul><li>").replace(/<\/li><\/p>/g, "</li></ul>");
    return md;
  }

  /* ---------- wiring ---------- */
  function setView(view) {
    $$(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.view === view)));
    $$("section[data-view]").forEach((s) => { s.style.display = s.dataset.view === view ? "" : "none"; });
    if (view === "scout") renderScout();
    if (view === "plan") renderPlan();
    if (view === "brief") renderBrief();
  }

  function bind() {
    $(".tabs").addEventListener("click", (e) => {
      const tab = e.target.closest(".tab");
      if (tab) setView(tab.dataset.view);
    });

    document.addEventListener("click", (e) => {
      const slot = e.target.closest("[data-kind]");
      const champ = e.target.closest("[data-champ]");
      const removeBan = e.target.closest("[data-removeban]");

      if (removeBan) {
        const [side, idx] = removeBan.dataset.removeban.split(":");
        delete currentGame().bans[side][Number(idx)];
        renderBoard();
        return;
      }
      if (slot) {
        active = { side: slot.dataset.side, role: slot.dataset.role || null, kind: slot.dataset.kind, banIndex: slot.dataset.banindex ? Number(slot.dataset.banindex) : undefined };
        renderBoard();
        return;
      }
      if (champ && active.side) {
        const name = champ.dataset.champ;
        if (active.kind === "ban") addBan(active.side, active.banIndex ?? 0, name);
        else addPick(active.side, active.role, name);
      }
    });

    $("#champSearch").addEventListener("input", renderChamps);
    $("#timerBtn").addEventListener("click", toggleTimer);
    $("#undoPick").addEventListener("click", undo);
    $("#nextGame").addEventListener("click", nextGame);

    $("#importBtn").addEventListener("click", () => {
      const rows = parseScout($("#scoutInput").value);
      if (!rows.length) { $("#importMsg").textContent = "No valid rows found. Each row needs team, player, role, champion, result."; return; }
      state.scout = rows;
      state.scoutSource = "import";
      $("#importMsg").textContent = `Imported ${rows.length} rows.`;
      renderScout();
    });
    $("#sampleBtn").addEventListener("click", () => {
      $("#scoutInput").value = SAMPLE;
      state.scout = parseScout(SAMPLE);
      $("#importMsg").textContent = `Loaded the sample series (${state.scout.length} rows).`;
      renderScout();
    });
    $("#onlyOpp").addEventListener("change", renderScout);

    ["teamA", "teamB", "format", "fearless", "startSide", "winCon", "priority"].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener("change", () => {
        state.series.a = $("#teamA").value || "Our team";
        state.series.b = $("#teamB").value || "Opponent";
        state.series.format = Number($("#format").value);
        state.series.fearless = $("#fearless").value === "on";
        state.series.startSide = $("#startSide").value;
        state.series.winCon = $("#winCon").value;
        state.series.priority = $("#priority").value;
        renderBoard();
        if ($("section[data-view=plan]").style.display !== "none") renderPlan();
      });
    });

    $("#printBtn").addEventListener("click", () => window.print());
    $("#copyBtn").addEventListener("click", async () => {
      const md = buildBrief();
      try {
        await navigator.clipboard.writeText(md);
        $("#copyMsg").textContent = "Copied.";
      } catch {
        $("#copyMsg").textContent = "Clipboard blocked by the browser; use Print instead.";
      }
    });
    $("#resetBtn").addEventListener("click", () => {
      if (!confirm("Clear the series, draft and scouting data stored in this browser?")) return;
      state = defaultState();
      active = { side: null, role: null, kind: "pick" };
      localStorage.removeItem(STORE);
      hydrateInputs();
      renderScout(); renderPlan(); renderBoard();
    });
  }

  function hydrateInputs() {
    $("#teamA").value = state.series.a;
    $("#teamB").value = state.series.b;
    $("#format").value = String(state.series.format);
    $("#fearless").value = state.series.fearless ? "on" : "off";
    $("#startSide").value = state.series.startSide;
    $("#winCon").value = state.series.winCon;
    $("#priority").value = state.series.priority;
    if (state.scout?.length && state.scoutSource === "import") {
      $("#scoutInput").value = state.scout.map((r) => [r.team, r.player, r.role, r.champion, r.result, r.side, r.date].join(",")).join("\n");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    hydrateInputs();
    bind();
    renderBoard();
    renderTimer();
    renderPlan();
    // A first visit gets the sample scouting so the tool is never an empty page.
    if (!state.scout?.length) {
      state.scout = parseScout(SAMPLE);
      $("#scoutInput").value = SAMPLE;
    }
    renderScout();
    save();
  });
})();
