import type { QuizQuestion } from "./types";

export type GradeDetail = {
  id: string;
  correct: boolean;
  correctIndex: number;
  explanation: string;
};

export type GradeResult = {
  score: number;
  total: number;
  details: GradeDetail[];
};

export function publicQuestions(questions: QuizQuestion[]) {
  return questions.map((question) => ({
    id: question.id,
    prompt: question.prompt,
    choices: question.choices,
  }));
}

export function gradeQuiz(questions: QuizQuestion[], answers: number[]): GradeResult {
  const details = questions.map((question, index) => {
    const answer = answers[index];
    const correct = answer === question.correctIndex;
    return {
      id: question.id,
      correct,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
    };
  });
  return {
    score: details.filter((detail) => detail.correct).length,
    total: questions.length,
    details,
  };
}
