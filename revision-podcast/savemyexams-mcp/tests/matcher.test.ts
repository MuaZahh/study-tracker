import { describe, it, expect } from "vitest";
import { fuzzyMatchChapter, type IndexEntry } from "../src/matcher.js";

const mockIndex: IndexEntry[] = [
  {
    title: "Halogen Compounds",
    chapterSlug: "15-halogen-compounds",
    topics: [
      {
        title: "Halogenoalkanes",
        topicSlug: "15-1-halogenoalkanes",
        subtopics: [
          { title: "Producing Halogenoalkanes", subtopicSlug: "producing-halogenoalkanes" },
          { title: "Reactivity of Halogenoalkanes", subtopicSlug: "reactivity-of-halogenoalkanes" },
        ],
      },
    ],
  },
  {
    title: "Organic Chemistry",
    chapterSlug: "10-organic-chemistry",
    topics: [
      {
        title: "Introduction to Organic Chemistry",
        topicSlug: "10-1-introduction-to-organic-chemistry",
        subtopics: [
          { title: "Naming Organic Compounds", subtopicSlug: "naming-organic-compounds" },
        ],
      },
    ],
  },
  {
    title: "Chemical Bonding",
    chapterSlug: "4-chemical-bonding",
    topics: [
      {
        title: "Ionic Bonding",
        topicSlug: "4-1-ionic-bonding",
        subtopics: [
          { title: "Ionic Compounds", subtopicSlug: "ionic-compounds" },
        ],
      },
    ],
  },
];

describe("fuzzyMatchChapter", () => {
  it("exact match returns the chapter", () => {
    const result = fuzzyMatchChapter("Halogen Compounds", mockIndex);
    expect(result[0].title).toBe("Halogen Compounds");
    expect(result[0].score).toBeGreaterThan(0.8);
  });

  it("partial match returns the best candidate", () => {
    const result = fuzzyMatchChapter("halogen", mockIndex);
    expect(result[0].title).toBe("Halogen Compounds");
  });

  it("close misspelling still matches", () => {
    const result = fuzzyMatchChapter("Halogen Componds", mockIndex);
    expect(result[0].title).toBe("Halogen Compounds");
  });

  it("returns multiple results sorted by score", () => {
    const result = fuzzyMatchChapter("organic", mockIndex);
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0].title).toBe("Organic Chemistry");
  });

  it("returns empty array for completely unrelated query", () => {
    const result = fuzzyMatchChapter("quantum electrodynamics", mockIndex);
    expect(result.length).toBe(0);
  });
});
