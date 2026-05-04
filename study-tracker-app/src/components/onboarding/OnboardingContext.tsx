import React, { createContext, useContext, useState } from 'react';

// Type definitions for our onboarding data
export interface SelectedTier {
    boardId: string;
    tierId: string;
}

export interface SelectedSubject {
    boardId: string;
    tierId: string;
    subjectId: string; // From the JSON
}

export interface SignUpCredentials {
    email: string;
    password: string;
}

export type CommitmentLevel = 'extreme' | 'very' | 'committed' | 'trying';

interface OnboardingData {
    credentials: SignUpCredentials | null;
    firstName: string | null;
    selectedTiers: SelectedTier[];
    selectedSubjects: SelectedSubject[];
    timezoneOffset: string;
    weeklyGoalHours: number;
    examFeeling: string | null;
    studyStruggles: string[];
    studyMotivation: string | null;
    successGoal: string | null;
    revisionMethods: string[];
    commitmentLevel: CommitmentLevel | null;
    isGoogleAuth: boolean;
}

interface OnboardingContextType {
    data: OnboardingData;
    updateData: (partial: Partial<OnboardingData>) => void;
    reset: () => void;
}

const defaultData: OnboardingData = {
    credentials: null,
    firstName: null,
    selectedTiers: [],
    selectedSubjects: [],
    timezoneOffset: '',
    weeklyGoalHours: 10,
    examFeeling: null,
    studyStruggles: [],
    studyMotivation: null,
    successGoal: null,
    revisionMethods: [],
    commitmentLevel: null,
    isGoogleAuth: false,
};

const OnboardingContext = createContext<OnboardingContextType>({
    data: defaultData,
    updateData: () => { },
    reset: () => { },
});

export function OnboardingProvider({ children }: { children: React.ReactNode }) {
    const [data, setData] = useState<OnboardingData>(defaultData);

    const updateData = (partial: Partial<OnboardingData>) => {
        setData((prev) => ({ ...prev, ...partial }));
    };

    const reset = () => {
        setData(defaultData);
    };

    return (
        <OnboardingContext.Provider value={{ data, updateData, reset }}>
            {children}
        </OnboardingContext.Provider>
    );
}

export function useOnboarding() {
    return useContext(OnboardingContext);
}
