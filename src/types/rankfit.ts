export type TabKey = 'home' | 'train' | 'fuel' | 'activity' | 'progress' | 'profile';

export type SexOption = 'm' | 'f';
export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type NutritionGoalId = 'maintain-weight' | 'muscle-development' | 'general-fitness';
export type NutritionDayType = 'training' | 'rest';
export type NutritionPeriod = '7d' | '30d' | '90d' | 'all';
export type TrainingPeriod = '7d' | '30d' | '90d' | 'all';
export type MealSource = 'manual' | 'photo-estimate' | 'assistant-estimate' | 'previous-log';
export type TargetProfileKey = 'default' | 'training' | 'rest';

export interface Profile {
  name?: string;
  sex: SexOption;
  age?: string | number;
  h?: string | number;
  w?: string | number;
  act: number;
  goal: number;
  maintenanceEstimateEnabled: boolean;
}

export interface WorkoutSet {
  id: string;
  d: string;
  ex: string;
  w: number;
  r: number;
}

export interface MealEntry {
  id: string;
  d: string;
  name: string;
  category?: MealCategory;
  servingQuantity?: number;
  servingUnit?: string;
  kcal: number;
  protein?: number;
  carbohydrates?: number;
  fat?: number;
  fiber?: number;
  estimated?: boolean;
  source?: MealSource;
}

export interface NutritionTargets {
  calories: number;
  protein: number;
  carbohydrates: number;
  fat: number;
  fiber: number;
}

export interface NutritionTargetProfiles {
  default: NutritionTargets;
  training: NutritionTargets;
  rest: NutritionTargets;
}

export interface StepRecord {
  date: string;
  steps: number;
  goalAtSync: number;
  source: 'browser-log' | 'health-connect' | 'sample';
  syncedAt: string;
  rewardEligible: boolean;
}

export interface WalkingChallengeSelection {
  weekStart: string;
  id: 'walk-10k-five-days' | 'walk-50k-week' | 'walk-goal-seven-days';
  goal: number | null;
}

export interface XpEvent {
  id: string;
  kind: string;
  date: string;
  points: number;
  label: string;
}

export interface WeightChallenge {
  id: string;
  ex: string;
  weight: number;
  reps: number;
  startDate: string;
}

export interface RankFitState {
  p: Profile;
  sets: WorkoutSet[];
  meals: MealEntry[];
  nutritionGoal: NutritionGoalId;
  nutritionTargets: NutritionTargetProfiles;
  nutritionDayOverrides: Record<string, NutritionDayType>;
  stepGoal: number;
  stepDays: StepRecord[];
  stepTrackingStartedOn: string | null;
  walkingChallenge: WalkingChallengeSelection | null;
  schedule: Record<string, string>;
  xpEvents: XpEvent[];
  challengeFrequency: 7 | 14;
  challengeStartDate: string | null;
  challengeCycle: number;
  challenges: WeightChallenge[];
}

export interface RankInfo {
  tier: string;
  tierIndex: number;
  nextTier: string | null;
  estimated1Rm: number;
  progressToNext: number;
  kgToNext: number | null;
}

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'celebration' | 'error';
  xpBadge?: string;
}
