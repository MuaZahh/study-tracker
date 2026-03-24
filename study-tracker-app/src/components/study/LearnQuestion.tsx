// src/components/study/LearnQuestion.tsx
import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '@/src/components/common/ThemeContext';
import { Typography, Spacing, BorderRadius, ThemeColors } from '@/src/constants/theme';
import { CORRECT_DELAY_MS } from '@/src/lib/learnEngine';
import type { LearnQuestion as LearnQuestionType } from '@/src/types/study';

interface LearnQuestionProps {
  question: LearnQuestionType;
  isRetry: boolean;
  onAnswer: (correct: boolean) => void;
}

export const LearnQuestion = React.memo(function LearnQuestion({ question, isRetry, onAnswer }: LearnQuestionProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);

  const handleOptionPress = useCallback((option: string) => {
    if (answered) return;

    setSelectedOption(option);
    setAnswered(true);

    const correct = option === question.correctAnswer;
    if (correct) {
      setTimeout(() => onAnswer(true), CORRECT_DELAY_MS);
    }
  }, [answered, question.correctAnswer, onAnswer]);

  const handleIncorrectContinue = useCallback(() => {
    if (answered && selectedOption !== question.correctAnswer) {
      onAnswer(false);
    }
  }, [answered, selectedOption, question.correctAnswer, onAnswer]);

  const isCorrectAnswered = answered && selectedOption === question.correctAnswer;
  const isIncorrectAnswered = answered && selectedOption !== question.correctAnswer;

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={isIncorrectAnswered ? handleIncorrectContinue : undefined}
      style={styles.root}
    >
      {/* Retry badge */}
      {isRetry && (
        <View style={styles.retryBadge}>
          <Text style={styles.retryBadgeText}>Let's try again</Text>
        </View>
      )}

      {/* Prompt area */}
      <View style={styles.promptArea}>
        <Text style={styles.promptText}>{question.prompt}</Text>
        <View style={styles.promptDivider} />
      </View>

      {/* Options */}
      <View style={styles.optionsContainer}>
        {question.options.map((option) => {
          const isSelected = selectedOption === option;
          const isCorrect = option === question.correctAnswer;
          const isCorrectOption = answered && isCorrect;
          const isWrongSelected = answered && isSelected && !isCorrect;
          const isDimmed = answered && !isCorrectOption;

          return (
            <TouchableOpacity
              key={option}
              style={[
                styles.optionCard,
                isCorrectOption && styles.optionCardCorrect,
                { opacity: isDimmed && !isCorrectOption ? 0.3 : 1 },
              ]}
              activeOpacity={answered ? 1 : 0.7}
              onPress={() => handleOptionPress(option)}
              disabled={answered}
            >
              <Text
                style={[
                  styles.optionText,
                  isCorrectOption && { color: colors.green },
                ]}
              >
                {option}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Correct feedback banner */}
      {isCorrectAnswered && (
        <View style={styles.correctBanner}>
          <Text style={styles.correctEmoji}>😊</Text>
          <Text style={styles.correctLabel}>CORRECT</Text>
        </View>
      )}

      {/* Incorrect feedback banner */}
      {isIncorrectAnswered && (
        <View style={styles.incorrectBanner}>
          <View style={styles.incorrectHeader}>
            <Text style={styles.incorrectEmoji}>😕</Text>
            <Text style={styles.incorrectLabel}>STUDY THIS ONE!</Text>
          </View>
          <View style={styles.incorrectDetail}>
            <Text style={styles.correctAnswerOverline}>CORRECT ANSWER:</Text>
            <Text style={styles.correctAnswerText}>{question.correctAnswer}</Text>
            <Text style={styles.wrongAnswerOverline}>YOU ANSWERED:</Text>
            <Text style={styles.wrongAnswerText}>{selectedOption}</Text>
          </View>
          <Text style={styles.tapToContinue}>Tap anywhere to continue</Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    retryBadge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.orangeDim,
      paddingHorizontal: Spacing.smd,
      paddingVertical: Spacing.xs,
      borderRadius: BorderRadius.full,
      marginBottom: Spacing.md,
    },
    retryBadgeText: {
      ...Typography.overline,
      color: colors.orange,
    },
    promptArea: {
      marginBottom: Spacing.md,
    },
    promptText: {
      ...Typography.bodyLead,
      color: colors.primaryText,
      textAlign: 'center',
      marginBottom: Spacing.md,
    },
    promptDivider: {
      height: 1,
      backgroundColor: colors.border,
    },
    optionsContainer: {
      gap: Spacing.smd,
    },
    optionCard: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
    },
    optionCardCorrect: {
      backgroundColor: colors.greenDim,
      borderColor: colors.green,
    },
    optionText: {
      ...Typography.body,
      color: colors.primaryText,
    },
    correctBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.greenDim,
      borderWidth: 1,
      borderColor: colors.green,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginTop: Spacing.md,
      gap: Spacing.sm,
    },
    correctEmoji: {
      fontSize: 20,
    },
    correctLabel: {
      ...Typography.overline,
      color: colors.green,
      fontWeight: 'bold',
    },
    incorrectBanner: {
      backgroundColor: colors.orangeDim,
      borderWidth: 1,
      borderColor: colors.orange,
      borderRadius: BorderRadius.lg,
      padding: Spacing.md,
      marginTop: Spacing.md,
      gap: Spacing.sm,
    },
    incorrectHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    incorrectEmoji: {
      fontSize: 20,
    },
    incorrectLabel: {
      ...Typography.overline,
      color: colors.orange,
      fontWeight: 'bold',
    },
    incorrectDetail: {
      gap: Spacing.xs,
    },
    correctAnswerOverline: {
      ...Typography.overline,
      color: colors.green,
    },
    correctAnswerText: {
      ...Typography.body,
      color: colors.primaryText,
    },
    wrongAnswerOverline: {
      ...Typography.overline,
      color: colors.red,
      marginTop: Spacing.xs,
    },
    wrongAnswerText: {
      ...Typography.body,
      color: colors.primaryText,
    },
    tapToContinue: {
      ...Typography.captionSmall,
      color: colors.secondaryText,
      textAlign: 'center',
      marginTop: Spacing.xs,
    },
  });
