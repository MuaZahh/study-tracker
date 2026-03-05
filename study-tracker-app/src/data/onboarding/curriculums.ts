import curriculumData from './curriculums.json';

export interface SubjectDef {
    id: string;
    name: string;
    syllabusYear?: string;
    chapters: string[];
}

export interface TierDef {
    id: string;
    name: string;
    subjects: SubjectDef[];
}

export interface BoardDef {
    id: string;
    name: string;
    shortName?: string;
    tiers: TierDef[];
}

export const CURRICULUMS = curriculumData as BoardDef[];

// Helper to find a specific board
export function getBoard(boardId: string): BoardDef | undefined {
    return CURRICULUMS.find(b => b.id === boardId);
}

// Helper to find a specific tier
export function getTier(boardId: string, tierId: string): TierDef | undefined {
    const board = getBoard(boardId);
    return board?.tiers.find(t => t.id === tierId);
}

// Helper to find a specific subject
export function getSubject(boardId: string, tierId: string, subjectId: string): SubjectDef | undefined {
    const tier = getTier(boardId, tierId);
    return tier?.subjects.find(s => s.id === subjectId);
}
