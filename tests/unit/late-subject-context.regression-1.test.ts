import { afterEach, describe, expect, it, vi } from "vitest";
import { DocumentObserver } from "../../src/content/document-observer";

afterEach(() => {
  document.body.replaceChildren();
});

function harness() {
  const frames: FrameRequestCallback[] = [];
  const seen: Element[] = [];
  const observer = new DocumentObserver({
    createResizeObserver: () => ({ observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }),
    requestAnimationFrame: (cb) => { frames.push(cb); return frames.length; },
    cancelAnimationFrame: vi.fn(),
  });
  observer.start((elements) => seen.push(...elements));
  const flush = async () => {
    await Promise.resolve();
    while (frames.length) frames.shift()!(0);
  };
  return { observer, seen, flush };
}

describe("late subject context", () => {
  it("re-evaluates media in a figure when its caption arrives after the image", async () => {
    const { observer, seen, flush } = harness();
    const figure = document.createElement("figure");
    const image = document.createElement("img");
    figure.append(image);
    document.body.append(figure);
    await flush();
    seen.length = 0;

    const caption = document.createElement("figcaption");
    caption.textContent = "Donald Trump at a rally";
    figure.append(caption);
    await flush();

    expect(seen).toContain(image);
    observer.stop();
  });

  it("re-evaluates media when an existing headline's text is filled in later", async () => {
    const { observer, seen, flush } = harness();
    const article = document.createElement("article");
    const heading = document.createElement("h1");
    heading.append(document.createTextNode(""));
    const image = document.createElement("img");
    article.append(heading, image);
    document.body.append(article);
    await flush();
    seen.length = 0;

    heading.firstChild!.textContent = "Trump speaks";
    await flush();

    expect(seen).toContain(image);
    observer.stop();
  });
});
