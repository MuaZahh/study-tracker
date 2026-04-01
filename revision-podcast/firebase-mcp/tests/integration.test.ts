import { describe, it, expect } from "vitest";
import { getRevisionsDueOn, listSubjectsWithChapters } from "../src/revisions.js";
import type { UserData } from "../src/firebase.js";

/**
 * Integration test with realistic data shapes matching
 * the actual Firebase document structure from App.jsx.
 */
describe("integration: realistic Firebase data", () => {
  const today = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  const realisticData: UserData = {
    subjects: [
      {
        id: 1,
        name: "Chemistry",
        studySessions: [
          {
            id: Date.now(),
            chapterName: "Halogen Compounds",
            studyDate: "2026-03-01",
            lastRevisionCompleted: -1,
            revisions: [
              { id: "rev-0", date: yesterday, cycle: "Day 3", completed: true },
              { id: "rev-1", date: today, cycle: "Day 7", completed: false },
              { id: "rev-2", date: "2099-12-31", cycle: "Day 14", completed: false },
            ],
          },
          {
            id: Date.now() + 1,
            chapterName: "Organic Chemistry",
            studyDate: "2026-03-15",
            lastRevisionCompleted: -1,
            revisions: [
              { id: "rev-0", date: today, cycle: "Day 14", completed: false },
            ],
          },
        ],
      },
      {
        id: 2,
        name: "Physics",
        studySessions: [],
      },
    ],
    dismissedRevisions: [],
  };

  it("finds exactly the revisions due today", () => {
    const result = getRevisionsDueOn(realisticData, today);
    expect(result).toHaveLength(2);
    expect(result.map((r) => r.chapterName)).toEqual([
      "Halogen Compounds",
      "Organic Chemistry",
    ]);
  });

  it("skips completed revisions even if due today", () => {
    const result = getRevisionsDueOn(realisticData, yesterday);
    expect(result).toHaveLength(0);
  });

  it("lists subjects including those with no sessions", () => {
    const result = listSubjectsWithChapters(realisticData);
    expect(result).toEqual([
      {
        subjectName: "Chemistry",
        chapters: ["Halogen Compounds", "Organic Chemistry"],
      },
      {
        subjectName: "Physics",
        chapters: [],
      },
    ]);
  });
});
