import { describe, it, expect } from "vitest";
import {
  getRevisionsDueOn,
  listSubjectsWithChapters,
} from "../src/revisions.js";
import type { UserData } from "../src/firebase.js";

const mockUserData: UserData = {
  subjects: [
    {
      id: 1,
      name: "Chemistry",
      studySessions: [
        {
          id: 1001,
          chapterName: "Halogen Compounds",
          studyDate: "2026-03-01",
          lastRevisionCompleted: -1,
          revisions: [
            { id: "rev-0", date: "2026-04-01", cycle: "Day 30", completed: false },
            { id: "rev-1", date: "2026-04-15", cycle: "Maintenance (30 days)", completed: false },
          ],
        },
        {
          id: 1002,
          chapterName: "Organic Chemistry",
          studyDate: "2026-03-20",
          lastRevisionCompleted: -1,
          revisions: [
            { id: "rev-0", date: "2026-04-01", cycle: "Day 12", completed: true },
            { id: "rev-1", date: "2026-04-01", cycle: "Day 12", completed: false },
          ],
        },
      ],
    },
    {
      id: 2,
      name: "Physics",
      studySessions: [
        {
          id: 2001,
          chapterName: "Waves",
          studyDate: "2026-03-15",
          lastRevisionCompleted: -1,
          revisions: [
            { id: "rev-0", date: "2026-04-01", cycle: "Day 14", completed: false },
          ],
        },
      ],
    },
  ],
  dismissedRevisions: ["1002-1"],
};

describe("getRevisionsDueOn", () => {
  it("returns uncompleted revisions due on the given date", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-01");
    expect(result).toEqual([
      {
        subject: "Chemistry",
        chapterName: "Halogen Compounds",
        revisionCycle: "Day 30",
        sessionId: 1001,
        revisionIndex: 0,
      },
      {
        subject: "Physics",
        chapterName: "Waves",
        revisionCycle: "Day 14",
        sessionId: 2001,
        revisionIndex: 0,
      },
    ]);
  });

  it("excludes dismissed revisions", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-01");
    const dismissed = result.find(
      (r) => r.sessionId === 1002 && r.revisionIndex === 1
    );
    expect(dismissed).toBeUndefined();
  });

  it("excludes completed revisions", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-01");
    const completed = result.find(
      (r) => r.sessionId === 1002 && r.revisionIndex === 0
    );
    expect(completed).toBeUndefined();
  });

  it("returns empty array when no revisions are due", () => {
    const result = getRevisionsDueOn(mockUserData, "2099-01-01");
    expect(result).toEqual([]);
  });

  it("returns empty array for empty subjects", () => {
    const empty: UserData = { subjects: [], dismissedRevisions: [] };
    const result = getRevisionsDueOn(empty, "2026-04-01");
    expect(result).toEqual([]);
  });

  it("includes overdue revisions when includeOverdue is true", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-15", true);
    // Should include the "2026-04-01" revisions that are overdue + the "2026-04-15" one
    expect(result.length).toBeGreaterThan(0);
    const halogen = result.find(r => r.chapterName === "Halogen Compounds" && r.revisionCycle === "Day 30");
    expect(halogen).toBeDefined();
  });

  it("does not include overdue when includeOverdue is false", () => {
    const result = getRevisionsDueOn(mockUserData, "2026-04-15", false);
    const halogen = result.find(r => r.chapterName === "Halogen Compounds" && r.revisionCycle === "Day 30");
    expect(halogen).toBeUndefined();
  });
});

describe("listSubjectsWithChapters", () => {
  it("returns subjects with unique chapter names", () => {
    const result = listSubjectsWithChapters(mockUserData);
    expect(result).toEqual([
      {
        subjectName: "Chemistry",
        chapters: ["Halogen Compounds", "Organic Chemistry"],
      },
      {
        subjectName: "Physics",
        chapters: ["Waves"],
      },
    ]);
  });

  it("returns empty array for no subjects", () => {
    const empty: UserData = { subjects: [], dismissedRevisions: [] };
    const result = listSubjectsWithChapters(empty);
    expect(result).toEqual([]);
  });
});
