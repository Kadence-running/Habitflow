const STORAGE_KEY = "habitflow_data_v1";
const THEME_KEY = "habitflow_theme";

const initialState = {
  habits: [],
  goals: [],
  history: {},
  calendarEmbedUrl: "",
  calendarViewMode: "WEEK"
};

let state = loadState();

const habitForm = document.getElementById("habitForm");
const goalForm = document.getElementById("goalForm");
const habitsList = document.getElementById("habitsList");
const goalsList = document.getElementById("goalsList");
const doneTodayEl = document.getElementById("doneToday");
const globalProgressEl = document.getElementById("globalProgress");
const activeGoalsEl = document.getElementById("activeGoals");
const streakValueEl = document.getElementById("streakValue");
const todayDateEl = document.getElementById("todayDate");
const globalBar = document.getElementById("globalBar");
const habitTemplate = document.getElementById("habitItemTemplate");
const goalTemplate = document.getElementById("goalItemTemplate");
const themeToggle = document.getElementById("themeToggle");
const resetAllBtn = document.getElementById("resetAll");
const checkAllTodayBtn = document.getElementById("checkAllToday");
const clearTodayBtn = document.getElementById("clearToday");
const calendarForm = document.getElementById("calendarForm");
const calendarUrlInput = document.getElementById("calendarUrl");
const calendarFrame = document.getElementById("calendarFrame");
const calendarContainer = document.getElementById("calendarContainer");
const unlinkCalendarBtn = document.getElementById("unlinkCalendar");
const calendarViewButtons = Array.from(document.querySelectorAll(".calendar-view-btn"));
const weeklyBarsEl = document.getElementById("weeklyBars");
const weeklyAverageEl = document.getElementById("weeklyAverage");
const dailyMessageEl = document.getElementById("dailyMessage");
const habitSearchInput = document.getElementById("habitSearch");
const habitFilterButtons = Array.from(document.querySelectorAll(".habit-filter"));
const exportDataBtn = document.getElementById("exportData");
const importDataInput = document.getElementById("importData");

const habitView = {
  search: "",
  filter: "all"
};

const todayKey = getDateKey(new Date());
todayDateEl.textContent = formatDate(new Date());

restoreTheme();
renderAll();

habitForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.getElementById("habitTitle").value.trim();
  const frequency = document.getElementById("habitFrequency").value;
  const color = document.getElementById("habitColor").value;
  if (!title) return;

  state.habits.unshift({
    id: crypto.randomUUID(),
    title,
    frequency,
    color,
    createdAt: Date.now()
  });
  habitForm.reset();
  document.getElementById("habitColor").value = color;
  saveState();
  renderAll();
});

goalForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.getElementById("goalTitle").value.trim();
  const target = clamp(Number(document.getElementById("goalTarget").value || 100), 1, 100);
  const deadline = document.getElementById("goalDeadline").value || null;
  if (!title) return;

  state.goals.unshift({
    id: crypto.randomUUID(),
    title,
    target,
    progress: 0,
    deadline,
    createdAt: Date.now()
  });
  goalForm.reset();
  saveState();
  renderAll();
});

themeToggle.addEventListener("click", () => {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
  themeToggle.textContent = isDark ? "Mode clair" : "Mode sombre";
});

resetAllBtn.addEventListener("click", () => {
  const ok = window.confirm("Supprimer toutes les habitudes, objectifs et historiques ?");
  if (!ok) return;
  state = structuredClone(initialState);
  saveState();
  renderAll();
});

checkAllTodayBtn.addEventListener("click", () => {
  const today = ensureTodayHistory();
  state.habits.forEach((habit) => {
    today[habit.id] = true;
  });
  saveState();
  renderAll();
});

clearTodayBtn.addEventListener("click", () => {
  const today = ensureTodayHistory();
  state.habits.forEach((habit) => {
    today[habit.id] = false;
  });
  saveState();
  renderAll();
});

habitSearchInput.addEventListener("input", () => {
  habitView.search = habitSearchInput.value.trim().toLowerCase();
  renderHabits();
});

habitFilterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    habitView.filter = button.dataset.filter || "all";
    habitFilterButtons.forEach((item) => item.classList.toggle("active", item === button));
    renderHabits();
  });
});

exportDataBtn.addEventListener("click", () => {
  const file = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `habitflow-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

importDataInput.addEventListener("change", async () => {
  const selected = importDataInput.files?.[0];
  if (!selected) return;

  try {
    const text = await selected.text();
    const parsed = JSON.parse(text);
    if (!isValidState(parsed)) throw new Error("invalid");
    state = sanitizeState(parsed);
    saveState();
    renderAll();
    window.alert("Import reussi.");
  } catch {
    window.alert("Fichier invalide. Utilise un export HabitFlow en JSON.");
  } finally {
    importDataInput.value = "";
  }
});

calendarForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = calendarUrlInput.value.trim();
  const embedUrl = extractGoogleCalendarEmbedUrl(raw);
  if (!embedUrl) {
    window.alert("Lien invalide. Utilise un lien Google Calendar d'intégration (embed).");
    return;
  }

  state.calendarEmbedUrl = embedUrl;
  saveState();
  renderCalendar();
});

calendarViewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.calendarViewMode = normalizeCalendarMode(button.dataset.mode);
    saveState();
    renderCalendar();
  });
});

unlinkCalendarBtn.addEventListener("click", () => {
  state.calendarEmbedUrl = "";
  calendarUrlInput.value = "";
  saveState();
  renderCalendar();
});

function renderAll() {
  renderHabits();
  renderGoals();
  renderDashboard();
  renderCalendar();
}

function renderHabits() {
  habitsList.innerHTML = "";
  const today = ensureTodayHistory();
  if (state.habits.length === 0) {
    habitsList.innerHTML = `<p class="goal-deadline">Ajoute ta première habitude pour commencer.</p>`;
    return;
  }

  const visibleHabits = state.habits.filter((habit) => {
    const bySearch =
      habitView.search.length === 0 || habit.title.toLowerCase().includes(habitView.search);
    const checked = !!today[habit.id];
    const byFilter =
      habitView.filter === "all" ||
      (habitView.filter === "done" && checked) ||
      (habitView.filter === "todo" && !checked);
    return bySearch && byFilter;
  });

  if (visibleHabits.length === 0) {
    habitsList.innerHTML = `<p class="goal-deadline">Aucune habitude ne correspond a ton filtre.</p>`;
    return;
  }

  for (const habit of visibleHabits) {
    const node = habitTemplate.content.firstElementChild.cloneNode(true);
    const checkbox = node.querySelector(".habit-check");
    const title = node.querySelector(".habit-title");
    const freq = node.querySelector(".habit-frequency");
    const deleteBtn = node.querySelector(".delete-habit");

    title.textContent = habit.title;
    title.style.color = habit.color;
    freq.textContent = habit.frequency === "daily" ? "Quotidienne" : "Hebdomadaire";
    checkbox.checked = !!today[habit.id];
    if (checkbox.checked) node.classList.add("done");

    checkbox.addEventListener("change", () => {
      today[habit.id] = checkbox.checked;
      saveState();
      renderAll();
    });

    deleteBtn.addEventListener("click", () => {
      state.habits = state.habits.filter((item) => item.id !== habit.id);
      for (const day of Object.keys(state.history)) {
        delete state.history[day][habit.id];
      }
      saveState();
      renderAll();
    });

    habitsList.appendChild(node);
  }
}

function renderGoals() {
  goalsList.innerHTML = "";
  if (state.goals.length === 0) {
    goalsList.innerHTML = `<p class="goal-deadline">Ajoute un objectif pour suivre ton avancement.</p>`;
    return;
  }

  for (const goal of state.goals) {
    const node = goalTemplate.content.firstElementChild.cloneNode(true);
    const title = node.querySelector(".goal-title");
    const deadline = node.querySelector(".goal-deadline");
    const value = node.querySelector(".goal-value");
    const range = node.querySelector(".goal-range");
    const goalBar = node.querySelector(".goal-bar");
    const deleteBtn = node.querySelector(".delete-goal");

    title.textContent = goal.title;
    deadline.textContent = goal.deadline ? `Échéance: ${goal.deadline}` : "Sans échéance";
    range.value = goal.progress;
    value.textContent = `${goal.progress}%`;
    goalBar.style.width = `${goal.progress}%`;

    range.addEventListener("input", () => {
      goal.progress = Number(range.value);
      value.textContent = `${goal.progress}%`;
      goalBar.style.width = `${goal.progress}%`;
      saveState();
      renderDashboard();
    });

    deleteBtn.addEventListener("click", () => {
      state.goals = state.goals.filter((item) => item.id !== goal.id);
      saveState();
      renderAll();
    });

    goalsList.appendChild(node);
  }
}

function renderDashboard() {
  const today = ensureTodayHistory();
  const habitsTotal = state.habits.length;
  const habitsDone = state.habits.filter((habit) => !!today[habit.id]).length;
  const habitsProgress = habitsTotal ? (habitsDone / habitsTotal) * 100 : 0;

  const goalsProgress =
    state.goals.length === 0
      ? 0
      : state.goals.reduce((acc, goal) => acc + (goal.progress / goal.target) * 100, 0) / state.goals.length;

  const globalProgress = Math.round((habitsProgress + goalsProgress) / 2);

  doneTodayEl.textContent = `${habitsDone}/${habitsTotal}`;
  globalProgressEl.textContent = `${globalProgress}%`;
  activeGoalsEl.textContent = `${state.goals.length}`;
  globalBar.style.width = `${globalProgress}%`;

  const streak = computeStreak();
  streakValueEl.textContent = `Série: ${streak} ${streak <= 1 ? "jour" : "jours"}`;
  dailyMessageEl.textContent = getDailyMessage(globalProgress, streak);
  renderWeeklyActivity();
}

function computeStreak() {
  if (state.habits.length === 0) return 0;
  let streak = 0;
  const cursor = new Date();

  while (true) {
    const key = getDateKey(cursor);
    const data = state.history[key];
    if (!data) break;
    const allDone = state.habits.every((habit) => data[habit.id]);
    if (!allDone) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function ensureTodayHistory() {
  if (!state.history[todayKey]) state.history[todayKey] = {};
  return state.history[todayKey];
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(initialState);
    const parsed = JSON.parse(raw);
    return {
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      history: parsed.history && typeof parsed.history === "object" ? parsed.history : {},
      calendarEmbedUrl:
        typeof parsed.calendarEmbedUrl === "string" ? parsed.calendarEmbedUrl : "",
      calendarViewMode: normalizeCalendarMode(parsed.calendarViewMode)
    };
  } catch {
    return structuredClone(initialState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function restoreTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const dark = saved === "dark";
  document.body.classList.toggle("dark", dark);
  themeToggle.textContent = dark ? "Mode clair" : "Mode sombre";
}

function renderCalendar() {
  const hasCalendar = !!state.calendarEmbedUrl;
  calendarContainer.classList.toggle("hidden", !hasCalendar);
  calendarFrame.src = hasCalendar
    ? ensureCalendarMode(state.calendarEmbedUrl, state.calendarViewMode)
    : "";
  calendarUrlInput.value = state.calendarEmbedUrl || "";
  const currentMode = normalizeCalendarMode(state.calendarViewMode);
  calendarViewButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === currentMode);
  });
}

function renderWeeklyActivity() {
  weeklyBarsEl.innerHTML = "";
  const points = [];

  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = getDateKey(date);
    const doneMap = state.history[key] || {};
    const total = state.habits.length;
    const done = state.habits.reduce((acc, habit) => acc + (doneMap[habit.id] ? 1 : 0), 0);
    const percent = total === 0 ? 0 : Math.round((done / total) * 100);
    points.push({ label: shortDay(date), percent });
  }

  const avg = points.length
    ? Math.round(points.reduce((acc, item) => acc + item.percent, 0) / points.length)
    : 0;
  weeklyAverageEl.textContent = `Moyenne: ${avg}%`;

  points.forEach((point) => {
    const item = document.createElement("div");
    item.className = "weekly-bar-item";
    item.innerHTML = `
      <div class="weekly-bar-wrap" title="${point.percent}%">
        <div class="weekly-bar-fill" style="height: ${point.percent}%"></div>
      </div>
      <span>${point.label}</span>
    `;
    weeklyBarsEl.appendChild(item);
  });
}

function getDailyMessage(progress, streak) {
  if (progress >= 90) return "Excellent rythme aujourd'hui, tu es en train de construire une vraie discipline.";
  if (progress >= 65) return "Tres bonne avancee. Un petit effort de plus et la journee est validee.";
  if (progress >= 35) return "Bonne lancée. Continue pas a pas pour garder ta dynamique.";
  if (streak >= 3) return "Ta serie est deja solide, garde ce cap aujourd'hui.";
  return "Commence par une petite action maintenant, l'elan fera le reste.";
}

function shortDay(date) {
  return date.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
}

function extractGoogleCalendarEmbedUrl(input) {
  if (!input) return "";
  const trimmed = input.trim();

  if (trimmed.includes("<iframe")) {
    const srcMatch = trimmed.match(/src="([^"]+)"/i);
    if (srcMatch?.[1]) return extractGoogleCalendarEmbedUrl(srcMatch[1]);
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return "";
  }

  const isGoogleCalendar = /(^|\.)google\.com$/i.test(url.hostname) && url.pathname.includes("/calendar");
  const isEmbed = url.pathname.includes("/embed");
  if (!isGoogleCalendar || !isEmbed) return "";
  return url.toString();
}

function ensureCalendarMode(urlValue, mode) {
  try {
    const url = new URL(urlValue);
    url.searchParams.set("mode", normalizeCalendarMode(mode));
    return url.toString();
  } catch {
    return urlValue;
  }
}

function normalizeCalendarMode(value) {
  return value === "DAY" || value === "MONTH" ? value : "WEEK";
}

function getDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDate(date) {
  return date.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isValidState(value) {
  if (!value || typeof value !== "object") return false;
  if (!Array.isArray(value.habits) || !Array.isArray(value.goals)) return false;
  if (typeof value.history !== "object" || value.history === null) return false;
  return true;
}

function sanitizeState(value) {
  return {
    habits: value.habits
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
        title: typeof item.title === "string" ? item.title : "Habitude",
        frequency: item.frequency === "weekly" ? "weekly" : "daily",
        color: typeof item.color === "string" ? item.color : "#8f1a2d",
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now()
      })),
    goals: value.goals
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
        title: typeof item.title === "string" ? item.title : "Objectif",
        target: clamp(Number(item.target || 100), 1, 100),
        progress: clamp(Number(item.progress || 0), 0, 100),
        deadline: typeof item.deadline === "string" && item.deadline ? item.deadline : null,
        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now()
      })),
    history: value.history && typeof value.history === "object" ? value.history : {},
    calendarEmbedUrl: typeof value.calendarEmbedUrl === "string" ? value.calendarEmbedUrl : "",
    calendarViewMode: normalizeCalendarMode(value.calendarViewMode)
  };
}
