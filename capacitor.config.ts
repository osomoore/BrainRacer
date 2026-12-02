import type { CapacitorConfig } from '@capacitor/cli';
import brand from './brand.json';

const quizCruisers = process.env.QUIZ_CRUISERS_BUILD === '1';

export default {
  appId: quizCruisers ? 'com.osomoore.quizcruisers' : 'com.osomoore.adventureworkshop',
  appName: quizCruisers ? 'Quiz Cruisers' : brand.workshopName,
  webDir: quizCruisers ? 'dist-quiz-cruisers' : 'dist-store',
  android: { path: quizCruisers ? 'native/quiz-cruisers/android' : 'native/android' },
} satisfies CapacitorConfig;
