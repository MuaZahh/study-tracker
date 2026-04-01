import { describe, it, expect } from "vitest";
import { htmlToMarkdown, parseIndexPage } from "../src/scraper.js";

describe("htmlToMarkdown", () => {
  it("extracts headings", () => {
    const html = `
      <div class="page-content">
        <h1>Halogen Compounds</h1>
        <p>This is a paragraph about halogens.</p>
      </div>
    `;
    const result = htmlToMarkdown(html);
    expect(result).toContain("# Halogen Compounds");
    expect(result).toContain("This is a paragraph about halogens.");
  });

  it("extracts lists", () => {
    const html = `
      <div class="page-content">
        <ul>
          <li>Item one</li>
          <li>Item two</li>
        </ul>
      </div>
    `;
    const result = htmlToMarkdown(html);
    expect(result).toContain("- Item one");
    expect(result).toContain("- Item two");
  });

  it("strips navigation and ads", () => {
    const html = `
      <nav>Navigation here</nav>
      <div class="page-content">
        <p>Actual content</p>
      </div>
      <div class="ad-banner">Buy stuff</div>
      <footer>Footer here</footer>
    `;
    const result = htmlToMarkdown(html);
    expect(result).not.toContain("Navigation here");
    expect(result).not.toContain("Buy stuff");
    expect(result).not.toContain("Footer here");
    expect(result).toContain("Actual content");
  });

  it("returns empty string for empty content", () => {
    const html = `<div class="page-content"></div>`;
    const result = htmlToMarkdown(html);
    expect(result.trim()).toBe("");
  });
});

describe("parseIndexPage", () => {
  it("parses chapter and topic links from index HTML", () => {
    const html = `
      <div class="revision-notes-index">
        <div class="chapter">
          <a href="/as/chemistry/cie/25/revision-notes/15-halogen-compounds/" class="chapter-link">
            <span>Halogen Compounds</span>
          </a>
          <div class="topics">
            <a href="/as/chemistry/cie/25/revision-notes/15-halogen-compounds/15-1-halogenoalkanes/" class="topic-link">
              <span>Halogenoalkanes</span>
            </a>
          </div>
        </div>
      </div>
    `;
    const result = parseIndexPage(html);
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0].title).toBe("Halogen Compounds");
    expect(result[0].chapterSlug).toBe("15-halogen-compounds");
  });
});
