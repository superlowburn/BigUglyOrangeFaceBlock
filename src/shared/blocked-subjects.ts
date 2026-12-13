import type { MediaCandidate } from "./media-types";

type StorageArea = {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

type StorageChangeListener = (
  changes: Record<string, { newValue?: unknown }>,
  area: string,
) => void;

type StorageChangeEvent = {
  addListener(listener: StorageChangeListener): void;
  removeListener(listener: StorageChangeListener): void;
};

export interface BlockedSubjectsConfig {
  enabled: boolean;
  keywords: string[];
}

export const blockedSubjectsKey = "blocked-subjects";
export const defaultTrumpKeywords = [
  "Donald Trump",
  "Donald J. Trump",
  "President Trump",
  "Former President Trump",
  "Trump",
  "@realDonaldTrump",
  "The Donald",
];

export function parseBlockedSubjects(value: unknown): BlockedSubjectsConfig {
  if (!value || typeof value !== "object") {
    return { enabled: value === undefined, keywords: [...defaultTrumpKeywords] };
  }
  const candidate = value as { enabled?: unknown; keywords?: unknown };
  const keywords = Array.isArray(candidate.keywords)
    ? uniqueKeywords(candidate.keywords.filter((item): item is string => typeof item === "string"))
    : [];
  return {
    enabled: candidate.enabled === true,
    keywords: keywords.length > 0 ? keywords : [...defaultTrumpKeywords],
  };
}

export function matchesBlockedSubject(
  element: HTMLElement,
  keywords: readonly string[],
): boolean {
  return Boolean(matchReason(element, keywords));
}

export function candidateMatchesBlockedSubject(
  candidate: MediaCandidate,
  config: BlockedSubjectsConfig,
): boolean {
  return config.enabled &&
    isSubjectCandidate(candidate) &&
    (matchesBlockedSubject(candidate.element, config.keywords) ||
      (candidate.kind === "background-image" && textMatchesBlockedSubject(
        candidate.element.ownerDocument.defaultView?.getComputedStyle(candidate.element).backgroundImage ?? "",
        config.keywords,
      )));
}

export class BlockedSubjectsStore {
  constructor(
    private readonly area: StorageArea,
    private readonly onChanged?: StorageChangeEvent,
  ) {}

  async get(): Promise<BlockedSubjectsConfig> {
    return parseBlockedSubjects((await this.area.get(blockedSubjectsKey))[blockedSubjectsKey]);
  }

  async set(config: BlockedSubjectsConfig): Promise<void> {
    await this.area.set({ [blockedSubjectsKey]: parseBlockedSubjects(config) });
  }

  watch(listener: (config: BlockedSubjectsConfig) => void): () => void {
    const onChange: StorageChangeListener = (changes, area) => {
      if (area === "local" && blockedSubjectsKey in changes) {
        listener(parseBlockedSubjects(changes[blockedSubjectsKey]?.newValue));
      }
    };
    this.onChanged?.addListener(onChange);
    return () => this.onChanged?.removeListener(onChange);
  }
}

export function uniqueKeywords(keywords: readonly string[]): string[] {
  const seen = new Set<string>();
  return keywords.flatMap((keyword) => {
    const normalized = keyword.replace(/\s+/gu, " ").trim();
    const key = normalized.toLocaleLowerCase();
    if (!normalized || seen.has(key)) return [];
    seen.add(key);
    return [normalized];
  });
}

export function matchReason(element: HTMLElement, keywords: readonly string[]): string | undefined {
  const specificKeywords = keywords.filter(keyword => keyword.toLowerCase() !== "trump");
  const matches = (text: string | null) => {
    if (!text) return false;
    const filename = /\.(?:jpe?g|png|webp|gif|avif)$/iu.test(text);
    if (filename && !/^(?:[\d\s_-]+)?trump\b/iu.test(text)) {
      return textMatchesBlockedSubject(text, specificKeywords);
    }
    const lead = text.split(/(?<=[a-z]{3})[.!?]\s+/u, 1)[0] ?? text;
    return textMatchesBlockedSubject(lead, keywords);
  };
  const descriptions = ["alt", "aria-label", "title"].map(name => element.getAttribute(name));
  if (descriptions.some(matches)) return "Matched the media description.";
  const caption = element.closest("figure")?.querySelector(":scope > figcaption");
  if (matches(caption?.textContent ?? null)) return "Matched the caption.";
  const described = descriptions.some(value => value?.trim()) || caption?.textContent?.trim();
  const urlKeywords = described ? specificKeywords : keywords;
  const matchesUrl = (value: string | null) => {
    if (!value || value.startsWith("data:")) return false;
    const filename = value.split(/[?#]/u)[0]?.split("/").pop() ?? "";
    return textMatchesBlockedSubject(filename, urlKeywords);
  };
  if (["src", "data-src", "poster"].some(name => matchesUrl(element.getAttribute(name)))) {
    return "Matched the media filename.";
  }
  if (caption?.textContent?.trim()) return;
  const link = element.closest("a[href]");
  if (link && link.querySelectorAll("img, video, iframe").length <= 1 &&
    (matchesUrl(link.getAttribute("href")) || (!described && ["aria-label", "title"].some(name => matches(link.getAttribute(name)))))) {
    return "Matched the linked story.";
  }
  const card = element.closest("article, shreddit-post, [data-testid*='post']");
  if (!card || element.closest("aside, nav, footer")) return;
  if (card.matches("article") && card.querySelector("h1, p")) return;
  const media = card.querySelectorAll("img, video, iframe");
  if (media.length !== 1 || media[0] !== element) return;
  const heading = card.querySelector("h1, h2, h3, h4, [slot='title'], [slot='post-title']");
  if (matches(heading?.textContent ?? null)) return "Matched the post title.";
}

function isSubjectCandidate(candidate: MediaCandidate): boolean {
  return candidate.kind === "image" ||
    candidate.kind === "background-image" ||
    candidate.kind === "native-video" ||
    candidate.kind === "video-iframe";
}

function subjectPattern(keyword: string): RegExp {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu");
}

function textMatchesBlockedSubject(text: string, keywords: readonly string[]): boolean {
  const normalized = text.replace(/[-_\s]+/gu, " ");
  const personal = normalized.replace(/\b(?:(?:melania|ivanka|eric|barron|tiffany) trump|(?:donald (?:j\.? )?)?trump (?:jr\b|junior\b)|trump(?:['’]s)? (?:tower|administration|tariffs?|organization|hotel|country|feud)\b)/giu, " ");
  return keywords.some(keyword => defaultTrumpKeywords.some(term => term.toLowerCase() === keyword.toLowerCase())
    ? subjectPattern(keyword).test(personal)
    : subjectPattern(keyword).test(text));
}
