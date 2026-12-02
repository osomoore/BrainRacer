declare const __QUIZ_CRUISERS__: boolean;

export const isQuizCruisers = typeof __QUIZ_CRUISERS__ !== 'undefined' && __QUIZ_CRUISERS__;
export const racerTitle = isQuizCruisers ? 'Quiz Cruisers' : 'BrainRacer';

export const useFireTvRemote = isQuizCruisers && typeof navigator !== 'undefined'
  && navigator.userAgent.includes('QuizCruisersFireTV');
