import {
  BlockedSubjectsStore,
  type BlockedSubjectsConfig,
} from "../shared/blocked-subjects";
import { pauseKey, siteKey, weekKey, weeklyCount } from "../shared/protection-state";

interface PageStatus { host: string; count: number }

async function currentPage(): Promise<PageStatus | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  const tabId = tab.id;
  const frames = await chrome.webNavigation.getAllFrames({ tabId });
  const reports = await Promise.all((frames ?? []).map(async ({ frameId }) => {
    const status = await chrome.tabs.sendMessage<string, PageStatus>(tabId, "page:status", { frameId })
      .catch(() => undefined);
    return { frameId, status };
  }));
  const host = reports.find(report => report.frameId === 0)?.status?.host;
  if (!host) return;
  return { host, count: reports.reduce((sum, report) => sum + (report.status?.count ?? 0), 0) };
}

export interface PopupChromeApi {
  currentPage?: () => Promise<PageStatus | undefined>;
  storage: {
    local: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
  runtime: { openOptionsPage(): Promise<void> };
}

const TITLE = "Big Ugly Orange Face";
const START_ERROR = "Subject settings are unavailable.";

function createTextElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className: string,
  text: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  element.className = className;
  element.textContent = text;
  return element;
}

export async function mountPopup(root: HTMLElement, chromeApi: PopupChromeApi): Promise<void> {
  root.replaceChildren();
  document.title = TITLE;

  const header = createTextElement("header", "popup-header", "");
  const logo = document.createElement("img");
  logo.className = "popup-logo";
  logo.src = "../icons/icon.svg";
  logo.alt = "";
  const headerCopy = createTextElement("div", "popup-header-copy", "");
  const heading = createTextElement("h1", "popup-title", TITLE);
  const tagline = createTextElement("p", "popup-tagline", "Donald Trump · Images & videos");
  headerCopy.append(heading, tagline);
  header.append(logo, headerCopy);

  const subjects = createTextElement("section", "popup-subjects", "");
  const subjectHeader = createTextElement("div", "popup-subject-header", "");
  const subjectsTitle = createTextElement("h2", "popup-subjects-title", "Protection");
  const switchLabel = createTextElement("label", "popup-switch-label", "");
  const subjectsState = createTextElement("span", "popup-subjects-state", "");
  const subjectSwitch = document.createElement("input");
  subjectSwitch.className = "popup-switch";
  subjectSwitch.type = "checkbox";
  subjectSwitch.setAttribute("role", "switch");
  subjectSwitch.setAttribute("aria-label", "Protection for Donald Trump images and videos");
  subjectSwitch.disabled = true;
  switchLabel.append(subjectsState, subjectSwitch);
  subjectHeader.append(subjectsTitle, switchLabel);
  const subjectsDescription = createTextElement("p", "popup-subjects-description", "");
  subjects.append(subjectHeader, subjectsDescription);
  const error = createTextElement("p", "popup-error", "");
  error.setAttribute("role", "alert");
  error.hidden = true;
  const settings = createTextElement("button", "popup-settings", "Settings & matching words");
  settings.type = "button";
  settings.addEventListener("click", () => void chromeApi.runtime.openOptionsPage());
  const privacy = createTextElement(
    "p",
    "popup-privacy",
    "Works locally. Your images never leave this device.",
  );
  const stats = createTextElement("div", "popup-stats", "");
  const pageCount = createTextElement("span", "", "");
  const weekCount = createTextElement("span", "", "");
  stats.append(pageCount, weekCount);
  const pause = createTextElement("button", "popup-action", "Pause for 15 minutes");
  const site = createTextElement("button", "popup-action", "");
  pause.disabled = true;
  site.hidden = true;
  root.append(header, subjects, stats, error, pause, site, settings, privacy);

  try {
    const store = new BlockedSubjectsStore(chromeApi.storage.local);
    const area = chromeApi.storage.local;
    let config: BlockedSubjectsConfig;
    let paused = false;
    let excluded = false;
    let host = "";
    let timer: number | undefined;
    const refresh = async () => {
      const page = await chromeApi.currentPage?.().catch(() => undefined);
      host = page?.host ?? "";
      const key = siteKey(host);
      const [saved, timing, exceptions, totals] = await Promise.all([
        store.get(), area.get(pauseKey), area.get(key), area.get(weekKey),
      ]);
      config = saved;
      const until = Number(timing[pauseKey]);
      paused = until > Date.now();
      excluded = exceptions[key] === true;
      renderSubjectState(config, subjectSwitch, subjectsState, subjectsDescription);
      if (config.enabled && paused) {
        subjectsState.textContent = "Paused";
        subjectsDescription.textContent = `Resumes at ${new Date(until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
      } else if (config.enabled && excluded) {
        subjectsDescription.textContent = `Off on ${host}`;
      } else if (config.enabled && chromeApi.currentPage) {
        subjectsDescription.textContent = host || "Unavailable on this page";
      }
      pause.textContent = paused ? "Resume protection" : "Pause for 15 minutes";
      pause.disabled = !config.enabled;
      site.hidden = !host;
      site.textContent = `${excluded ? "Enable" : "Disable"} on ${host}`;
      pageCount.textContent = `${page?.count ?? "—"} hidden on this page`;
      weekCount.textContent = `${weeklyCount(totals[weekKey])} this week`;
      subjectSwitch.disabled = site.disabled = false;
      window.clearTimeout(timer);
      if (paused) timer = window.setTimeout(() => void refresh(), until - Date.now() + 50);
    };
    await refresh();
    const save = async (items: Record<string, unknown>) => {
      subjectSwitch.disabled = pause.disabled = site.disabled = true;
      try {
        await area.set(items);
        error.hidden = true;
        await refresh();
        if (chromeApi.currentPage) window.setTimeout(() => void refresh(), 250);
      } catch {
        subjectSwitch.checked = config.enabled;
        subjectSwitch.disabled = site.disabled = false;
        pause.disabled = !config.enabled;
        error.textContent = START_ERROR;
        error.hidden = false;
      }
    };
    subjectSwitch.addEventListener("change", () => {
      void save({ "blocked-subjects": { ...config, enabled: subjectSwitch.checked }, [pauseKey]: 0 });
    });
    pause.onclick = () => void save({ [pauseKey]: paused ? 0 : Date.now() + 15 * 60_000 });
    site.onclick = () => void save({ [siteKey(host)]: !excluded });
  } catch {
    error.textContent = START_ERROR;
    error.hidden = false;
  }
}

function renderSubjectState(
  config: BlockedSubjectsConfig,
  subjectSwitch: HTMLInputElement,
  state: HTMLElement,
  description: HTMLElement,
): void {
  subjectSwitch.checked = config.enabled;
  state.textContent = config.enabled ? "On" : "Off";
  description.textContent = config.enabled
    ? "Likely pictures of Donald Trump are frosted on every site."
    : "Pictures of Donald Trump are currently visible.";
}

const popupRoot = document.querySelector<HTMLElement>("#app");
if (popupRoot && typeof chrome !== "undefined") {
  void mountPopup(popupRoot, {
    currentPage,
    storage: {
      local: {
        get: (key) => chrome.storage.local.get(key),
        set: (items) => chrome.storage.local.set(items),
      },
    },
    runtime: { openOptionsPage: () => chrome.runtime.openOptionsPage() },
  });
}
