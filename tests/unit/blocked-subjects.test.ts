import { describe, expect, it } from "vitest";
import {
  candidateMatchesBlockedSubject,
  defaultTrumpKeywords,
  matchesBlockedSubject,
  parseBlockedSubjects,
} from "../../src/shared/blocked-subjects";

describe("blocked subjects", () => {
  it("starts on without overriding an explicit opt-out", () => {
    expect(parseBlockedSubjects(undefined).enabled).toBe(true);
    expect(parseBlockedSubjects({ enabled: false }).enabled).toBe(false);
  });

  it("does not spread a headline across article photos", () => {
    document.body.innerHTML = `<article><h1>Trump speaks</h1>
      <figure><img><figcaption>Trump at the podium</figcaption></figure>
      <figure><img alt="A lake"><figcaption>A quiet afternoon</figcaption></figure></article>`;
    expect([...document.images].map(image => matchesBlockedSubject(image, defaultTrumpKeywords)))
      .toEqual([true, false]);
  });

  it("does not override a description with a surname in a story slug or agency filename", () => {
    document.body.innerHTML = `<a href="/politics/trump-golf"><img alt="Golfers play near trees" src="usa-trump-golf.jpg"></a>`;
    expect(matchesBlockedSubject(document.images[0]!, defaultTrumpKeywords)).toBe(false);
  });

  it("does not spread a shared story link across gallery slides", () => {
    document.body.innerHTML = `<a href="/donald-trump"><img alt="Donald Trump"><img><img></a>`;
    expect([...document.images].map(image => matchesBlockedSubject(image, defaultTrumpKeywords)))
      .toEqual([true, false, false]);
  });

  it.each([
    "23236793 - Pelosi Trump Legacy vrt.00_00_41_24.Still001.jpg",
    "Nancy Pelosi speaks at a press conference. The articles of impeachment charge President Trump with abuse of power.",
  ])("ignores story context in a photo description: %s", alt => {
    const image = document.createElement("img");
    image.alt = alt;
    image.src = "23236793-pelosi-trump-legacy.jpg";
    expect(matchesBlockedSubject(image, defaultTrumpKeywords)).toBe(false);
  });

  it.each(["Melania Trump", "Donald Trump Jr.", "Eric Trump", "Trump Tower", "Trump's tariffs", "trump-administration.jpg"])("ignores ambiguous metadata: %s", alt => {
    const image = document.createElement("img");
    image.alt = alt;
    expect(matchesBlockedSubject(image, defaultTrumpKeywords)).toBe(false);
    image.alt += " with Donald Trump";
    expect(matchesBlockedSubject(image, defaultTrumpKeywords)).toBe(true);
  });

  it.each([
    "Donald Trump speaks at a podium",
    "President Trump addresses reporters",
    "A post from @realDonaldTrump",
    "The Donald returns to Washington",
  ])("matches Trump wording in image metadata: %s", (alt) => {
    const image = document.createElement("img");
    image.alt = alt;

    expect(matchesBlockedSubject(image, defaultTrumpKeywords)).toBe(true);
  });

  it("matches the nearest post title when the image has no description", () => {
    const article = document.createElement("shreddit-post");
    article.innerHTML = "<h2>Donald J. Trump holds a campaign event</h2><img>";

    expect(matchesBlockedSubject(article.querySelector("img")!, defaultTrumpKeywords)).toBe(true);
  });

  it("matches a semantic article headline without leaking into a neighboring article", () => {
    document.body.innerHTML = `
      <article><div><h3>Foreign Gifts in Trump’s Washington</h3><img alt="Workers unload a crate"></div></article>
      <article><div><h3>Smithsonian Museum Plan</h3><img alt="Museum exterior"></div></article>`;
    const images = document.querySelectorAll("img");

    expect(matchesBlockedSubject(images[0]!, defaultTrumpKeywords)).toBe(true);
    expect(matchesBlockedSubject(images[1]!, defaultTrumpKeywords)).toBe(false);
  });

  it("uses the article headline when an image is nested inside a figure", () => {
    document.body.innerHTML = `
      <article><h3>Foreign Gifts in Trump’s Washington</h3><figure><img alt=""></figure></article>`;

    expect(matchesBlockedSubject(document.querySelector("img")!, defaultTrumpKeywords)).toBe(true);
  });

  it("does not leak a subject from secondary headlines in the same article", () => {
    document.body.innerHTML = `
      <article>
        <figure>
          <img alt="Stella Parton and Dolly Parton at a conference">
          <figcaption>Stella and Dolly Parton in Nashville</figcaption>
        </figure>
        <h1>Dolly Parton remembered by her sister</h1>
        <aside>
          <h2>Most viewed</h2>
          <h3>Trump official faces inquiry</h3>
        </aside>
      </article>`;

    expect(matchesBlockedSubject(document.querySelector("img")!, defaultTrumpKeywords)).toBe(false);
  });

  it("matches a subject named only in the linked story URL", () => {
    const link = document.createElement("a");
    link.href = "/2026/08/21/politics/donald-trump-south-carolina-republicans";
    const image = document.createElement("img");
    image.alt = "Sen. Darline Graham at a campaign event";
    link.append(image);

    expect(matchesBlockedSubject(image, defaultTrumpKeywords)).toBe(true);
  });

  it("matches a background-image candidate named only in its image URL", () => {
    const card = document.createElement("div");
    card.style.backgroundImage = 'url("https://cdn.example/donald-trump-rally.jpg")';

    expect(candidateMatchesBlockedSubject(
      { element: card, kind: "background-image" },
      { enabled: true, keywords: ["Trump"] },
    )).toBe(true);
  });

  it("matches supported video candidates from local poster and title evidence", () => {
    const nativeVideo = document.createElement("video");
    nativeVideo.poster = "donald-trump-campaign.jpg";
    const providerFrame = document.createElement("iframe");
    providerFrame.title = "Donald Trump campaign video";
    const config = { enabled: true, keywords: ["Trump"] };

    expect(candidateMatchesBlockedSubject(
      { element: nativeVideo, kind: "native-video" },
      config,
    )).toBe(true);
    expect(candidateMatchesBlockedSubject(
      { element: providerFrame, kind: "video-iframe" },
      config,
    )).toBe(true);
  });

  it("does not use unrelated page text or broad political language", () => {
    document.body.innerHTML = `
      <h1>Latest Donald Trump coverage</h1>
      <article><h2>The president meets foreign leaders</h2><img alt="A diplomatic meeting"></article>`;

    expect(matchesBlockedSubject(document.querySelector("img")!, defaultTrumpKeywords)).toBe(false);
  });

  it("accepts a normalized editable keyword list and rejects malformed storage", () => {
    expect(parseBlockedSubjects({ enabled: true, keywords: ["  Trump  ", "", "Trump", "DJT"] }))
      .toEqual({ enabled: true, keywords: ["Trump", "DJT"] });
    expect(parseBlockedSubjects({ enabled: "yes", keywords: ["Trump"] }).enabled).toBe(false);
  });
});
