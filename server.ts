import 'dotenv/config';
import express, {type NextFunction, type Request, type Response} from 'express';
import rateLimit, {ipKeyGenerator} from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {getApp, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = 'gemini-helium';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_BASE64_BYTES = 4_500_000; // ~3.3 MB raw image

function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {projectId?: string};
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed.projectId;
      }
    }
  } catch {
    // fall through to env var
  }
  return process.env.FIREBASE_PROJECT_ID?.trim() || null;
}

const firebaseProjectId = getFirebaseProjectId();
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({projectId: firebaseProjectId})
  : null;

interface AuthedRequest extends Request {
  authUid?: string;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!adminApp) {
    res.status(503).json({error: 'Authentication is not configured on the server.'});
    return;
  }
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    res.status(401).json({error: 'Sign in to use AI features.'});
    return;
  }
  try {
    // verifyIdToken without revocation check requires zero IAM roles and works on all projects
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.authUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({error: 'Your session expired. Please sign in again.'});
  }
}

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => {
    const authed = req as AuthedRequest;
    if (authed.authUid) return `uid:${authed.authUid}`;
    return `ip:${ipKeyGenerator(req.ip || 'unknown')}`;
  },
  message: {error: 'Too many AI requests. Please wait a minute and try again.'},
});

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & {status?: number}).status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getUpstreamErrorDetails(error: unknown): {status: number; message: string} {
  const err = error as {status?: number; code?: number; message?: string};
  const rawStatus = Number(err?.status ?? err?.code);
  const message =
    typeof err?.message === 'string' && err.message.trim()
      ? err.message.trim()
      : 'AI request failed. Please try again.';
  if (rawStatus === 400 || rawStatus === 401 || rawStatus === 403 || rawStatus === 404 || rawStatus === 429 || rawStatus === 503) {
    return {status: rawStatus, message};
  }
  if (/rate limit|quota|429/i.test(message)) {
    return {status: 429, message};
  }
  if (/api key|unauthorized|401|403/i.test(message)) {
    return {status: 503, message: 'Server Gemini API key is invalid or unauthorized.'};
  }
  return {status: 502, message};
}

function extractJsonText(interaction: unknown): string {
  const candidate = interaction as {
    output_text?: unknown;
    outputs?: Array<{type?: string; text?: string}>;
  };
  if (typeof candidate?.output_text === 'string' && candidate.output_text.trim()) {
    return candidate.output_text.trim();
  }
  if (Array.isArray(candidate?.outputs)) {
    for (let i = candidate.outputs.length - 1; i >= 0; i--) {
      const part = candidate.outputs[i];
      if (part?.type === 'text' && typeof part.text === 'string' && part.text.trim()) {
        return part.text.trim();
      }
    }
  }
  throw new Error('The AI response did not include structured JSON text.');
}

function safeParseJson<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({limit: '6mb'}));

app.get('/api/health', (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY');
  res.json({ok: true, aiConfigured: configured});
});

// Require a valid Firebase ID token and rate-limit every AI endpoint
app.use('/api/ai', requireFirebaseAuth, aiLimiter);

app.post('/api/ai/parse-command', async (req, res) => {
  try {
    const command = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
    const recentExercises = Array.isArray(req.body?.recentExercises)
      ? req.body.recentExercises
          .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 20)
      : [];

    if (!command) {
      res.status(400).json({error: 'Enter a workout or meal command to parse.'});
      return;
    }
    if (command.length > 500) {
      res.status(400).json({error: 'Keep your command under 500 characters.'});
      return;
    }

    const ai = getAiClient();
    const exerciseHint = recentExercises.length
      ? `The user's previously logged exercise names (reuse exact casing when matching): ${recentExercises.join(', ')}.`
      : '';

    const systemInstruction = `You are RankFit's structured fitness & meal command parser.
Convert a user's natural language fitness log entry into structured JSON actions.
Rules:
- Support multiple sets in a single sentence (e.g. "bench 70x8, 72.5x6" -> 2 set entries in sets[]).
- Weight must be in kg. If the user writes lb/lbs, convert to kg (round to nearest 0.5). If bodyweight ("BW", "bodyweight", "pullups 10 reps"), use weight 0.
- Support exercise name normalization in Title Case (e.g. "rdl" -> "Romanian Deadlift", "ohp" -> "Overhead Press", "bench" -> "Bench Press", "squat" -> "Squat").
- If the user asks about their last/previous lift (e.g. "last squat", "what did I bench last time"), put that exercise name in lastSetQuery and leave sets empty unless they also logged sets.
- If the user mentions food or meals, include them in meals[]. If calories/macros were given, use them and set estimated: false. If not given (e.g. "ate a banana"), provide realistic nutrition estimates and set estimated: true.
- If the user explicitly logs daily steps (e.g. "walked 9200 steps"), set steps to that integer.
- Return a concise friendly reply in summary.
- If nothing actionable fits (e.g. unrelated question), leave arrays empty, steps null, lastSetQuery null, and explain what formats work in errorMessage.
${exerciseHint}`;

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction: systemInstruction,
      input: command,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            sets: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  exercise: {type: 'string'},
                  weightKg: {type: 'number'},
                  reps: {type: 'integer'},
                },
                required: ['exercise', 'weightKg', 'reps'],
              },
            },
            meals: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  name: {type: 'string'},
                  category: {type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack']},
                  calories: {type: 'number'},
                  protein: {type: ['number', 'null']},
                  carbohydrates: {type: ['number', 'null']},
                  fat: {type: ['number', 'null']},
                  fiber: {type: ['number', 'null']},
                  estimated: {type: 'boolean'},
                },
                required: ['name', 'category', 'calories', 'estimated'],
              },
            },
            lastSetQuery: {type: ['string', 'null']},
            steps: {type: ['integer', 'null']},
            summary: {type: 'string'},
            errorMessage: {type: ['string', 'null']},
          },
          required: ['sets', 'meals', 'lastSetQuery', 'steps', 'summary', 'errorMessage'],
        },
      },
    });

    const parsed = safeParseJson<{
      sets?: Array<{exercise?: string; weightKg?: number; reps?: number}>;
      meals?: Array<{
        name?: string;
        category?: string;
        calories?: number;
        protein?: number | null;
        carbohydrates?: number | null;
        fat?: number | null;
        fiber?: number | null;
        estimated?: boolean;
      }>;
      lastSetQuery?: string | null;
      steps?: number | null;
      summary?: string;
      errorMessage?: string | null;
    }>(extractJsonText(interaction));

    const validCategories = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
    const cleanSets = Array.isArray(parsed.sets)
      ? parsed.sets
          .map(s => ({
            exercise: String(s?.exercise ?? '').trim().slice(0, 80),
            weightKg: Number(s?.weightKg ?? 0),
            reps: Math.round(Number(s?.reps ?? 0)),
          }))
          .filter(s => s.exercise.length > 0 && Number.isFinite(s.weightKg) && s.weightKg >= 0 && s.weightKg <= 2000 && s.reps >= 1 && s.reps <= 500)
          .slice(0, 20)
      : [];

    const toOptMacro = (v: unknown): number | undefined => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 5000 ? Math.round(n * 10) / 10 : undefined;
    };

    const cleanMeals = Array.isArray(parsed.meals)
      ? parsed.meals
          .map(m => ({
            name: String(m?.name ?? '').trim().slice(0, 120),
            category: validCategories.has(String(m?.category)) ? String(m?.category) : 'snack',
            calories: Math.round(Number(m?.calories ?? 0)),
            protein: toOptMacro(m?.protein),
            carbohydrates: toOptMacro(m?.carbohydrates),
            fat: toOptMacro(m?.fat),
            fiber: toOptMacro(m?.fiber),
            estimated: Boolean(m?.estimated ?? true),
          }))
          .filter(m => m.name.length > 0 && Number.isFinite(m.calories) && m.calories > 0 && m.calories <= 30000)
          .slice(0, 10)
      : [];

    const lastSetQuery =
      typeof parsed.lastSetQuery === 'string' && parsed.lastSetQuery.trim()
        ? parsed.lastSetQuery.trim().slice(0, 80)
        : null;
    const rawSteps = parsed.steps !== null && parsed.steps !== undefined ? Math.round(Number(parsed.steps)) : null;
    const steps = rawSteps !== null && Number.isSafeInteger(rawSteps) && rawSteps >= 0 && rawSteps <= 300000 ? rawSteps : null;

    res.json({
      sets: cleanSets,
      meals: cleanMeals,
      lastSetQuery,
      steps,
      summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 200) : '',
      errorMessage: typeof parsed.errorMessage === 'string' && parsed.errorMessage.trim() ? parsed.errorMessage.trim().slice(0, 240) : null,
    });
  } catch (error) {
    const {status, message} = getUpstreamErrorDetails(error);
    console.error('[/api/ai/parse-command] Error:', message);
    res.status(status).json({error: message});
  }
});

app.post('/api/ai/analyze-meal-photo', async (req, res) => {
  try {
    const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'image/jpeg';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 240) : '';

    if (!rawBase64) {
      res.status(400).json({error: 'No meal image was provided.'});
      return;
    }
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({error: 'Unsupported image format. Please upload a JPEG, PNG, WebP, or GIF image.'});
      return;
    }

    const strippedBase64 = rawBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    if (strippedBase64.length > MAX_IMAGE_BASE64_BYTES) {
      res.status(413).json({error: 'Image is too large. Try a smaller photo.'});
      return;
    }

    const ai = getAiClient();
    const promptText = note
      ? `Inspect this live meal photo carefully. Identify EVERY visible food item, sauce, dressing, oil, side, and drink. Estimate realistic weight in grams, calories, protein, carbs, fat, and fiber for each item, plus overall sugar (g), sodium (mg), totalWeightGrams, and a balanced healthScore (1-10). Ensure top-level totals match the sum of all items. User note: "${note}". Return JSON matching the schema.`
      : 'Inspect this live meal photo carefully. Identify EVERY visible food item, sauce, dressing, oil, side, and drink. Estimate realistic weight in grams, calories, protein, carbs, fat, and fiber for each item, plus overall sugar (g), sodium (mg), totalWeightGrams, and a balanced healthScore (1-10). Ensure top-level totals match the sum of all items. Return JSON matching the schema.';

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      generation_config: {thinking_level: 'low'},
      system_instruction:
        'You are a precision sports nutrition visual estimator. Use plate geometry, utensils, and typical food density to estimate realistic gram weights for each visible ingredient separately (including oils, sauces, butter, dressings, and garnishes). Never fabricate extreme values. Sum the itemized nutrition into the top-level meal totals accurately. If the image clearly does not contain food or drink, explain that in notes and set calories to 0 and items to [].',
      input: [
        {type: 'text', text: promptText},
        {type: 'image', data: strippedBase64, mime_type: mimeType},
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: {type: 'string'},
            category: {type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack']},
            servingQuantity: {type: 'number'},
            servingUnit: {type: 'string'},
            totalWeightGrams: {type: 'number'},
            calories: {type: 'number'},
            protein: {type: 'number'},
            carbohydrates: {type: 'number'},
            fat: {type: 'number'},
            fiber: {type: 'number'},
            sugar: {type: 'number'},
            sodium: {type: 'number'},
            healthScore: {type: 'integer'},
            confidence: {type: 'string', enum: ['low', 'medium', 'high']},
            notes: {type: 'string'},
            items: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  name: {type: 'string'},
                  portionLabel: {type: 'string'},
                  weightGrams: {type: 'number'},
                  calories: {type: 'number'},
                  protein: {type: 'number'},
                  carbohydrates: {type: 'number'},
                  fat: {type: 'number'},
                  fiber: {type: 'number'},
                },
                required: [
                  'name',
                  'portionLabel',
                  'weightGrams',
                  'calories',
                  'protein',
                  'carbohydrates',
                  'fat',
                  'fiber',
                ],
              },
            },
          },
          required: [
            'name',
            'category',
            'servingQuantity',
            'servingUnit',
            'totalWeightGrams',
            'calories',
            'protein',
            'carbohydrates',
            'fat',
            'fiber',
            'sugar',
            'sodium',
            'healthScore',
            'confidence',
            'notes',
            'items',
          ],
        },
      },
    });

    const parsed = safeParseJson<{
      name?: string;
      category?: string;
      servingQuantity?: number;
      servingUnit?: string;
      totalWeightGrams?: number;
      calories?: number;
      protein?: number;
      carbohydrates?: number;
      fat?: number;
      fiber?: number;
      sugar?: number;
      sodium?: number;
      healthScore?: number;
      confidence?: string;
      notes?: string;
      items?: Array<{
        name?: string;
        portionLabel?: string;
        weightGrams?: number;
        calories?: number;
        protein?: number;
        carbohydrates?: number;
        fat?: number;
        fiber?: number;
      }>;
    }>(extractJsonText(interaction));

    const calories = Math.round(Number(parsed.calories ?? 0));
    if (!Number.isFinite(calories) || calories <= 0) {
      res.status(422).json({
        error: parsed.notes?.trim() || 'Could not clearly identify food in this frame. Point closer with good lighting and try again.',
      });
      return;
    }

    const validCategories = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
    const validConfidence = new Set(['low', 'medium', 'high']);
    const clampNum = (v: unknown, max: number) => {
      const n = Number(v ?? 0);
      if (!Number.isFinite(n) || n < 0) return 0;
      return Math.min(max, Math.round(n * 10) / 10);
    };

    const cleanItems = Array.isArray(parsed.items)
      ? parsed.items
          .map(it => ({
            name: String(it?.name || 'Food item').trim().slice(0, 80),
            portionLabel: String(it?.portionLabel || '1 serving').trim().slice(0, 60),
            weightGrams: Math.max(0, Math.min(5000, Math.round(Number(it?.weightGrams ?? 0)))),
            calories: Math.max(0, Math.min(10000, Math.round(Number(it?.calories ?? 0)))),
            protein: clampNum(it?.protein, 500),
            carbohydrates: clampNum(it?.carbohydrates, 1000),
            fat: clampNum(it?.fat, 500),
            fiber: clampNum(it?.fiber, 200),
          }))
          .filter(it => it.name.length > 0 && (it.calories > 0 || it.weightGrams > 0))
          .slice(0, 16)
      : [];

    const summedWeight = cleanItems.reduce((acc, it) => acc + it.weightGrams, 0);
    const totalWeightGrams = Math.max(0, Math.min(10000, Math.round(Number(parsed.totalWeightGrams) || summedWeight)));
    const rawScore = Math.round(Number(parsed.healthScore ?? 7));
    const healthScore = Number.isFinite(rawScore) ? Math.max(1, Math.min(10, rawScore)) : 7;

    res.json({
      name: String(parsed.name || 'Scanned meal').trim().slice(0, 120),
      category: validCategories.has(String(parsed.category)) ? String(parsed.category) : 'lunch',
      servingQuantity: Math.max(0.25, Math.min(100, clampNum(parsed.servingQuantity || 1, 100))),
      servingUnit: String(parsed.servingUnit || 'serving').trim().slice(0, 40),
      totalWeightGrams,
      calories: Math.min(30000, calories),
      protein: clampNum(parsed.protein, 1000),
      carbohydrates: clampNum(parsed.carbohydrates, 2000),
      fat: clampNum(parsed.fat, 1000),
      fiber: clampNum(parsed.fiber, 500),
      sugar: clampNum(parsed.sugar, 1000),
      sodium: Math.max(0, Math.min(20000, Math.round(Number(parsed.sodium ?? 0)))),
      healthScore,
      confidence: validConfidence.has(String(parsed.confidence)) ? String(parsed.confidence) : 'medium',
      notes: String(parsed.notes || '').trim().slice(0, 240),
      items: cleanItems,
    });
  } catch (error) {
    const {status, message} = getUpstreamErrorDetails(error);
    console.error('[/api/ai/analyze-meal-photo] Error:', message);
    res.status(status).json({error: message});
  }
});

app.post('/api/ai/voice-assistant', async (req, res) => {
  try {
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const ctx = (req.body?.context && typeof req.body.context === 'object' ? req.body.context : {}) as {
      recentExercises?: unknown;
      activeChallenges?: unknown;
      walkingChallenge?: unknown;
      dailyQuest?: unknown;
      weeklyQuest?: unknown;
      level?: unknown;
      totalXp?: unknown;
      todaySets?: unknown;
      todaySteps?: unknown;
      stepGoal?: unknown;
      todayCalories?: unknown;
      todayWorkoutName?: unknown;
    };

    if (!transcript) {
      res.status(400).json({error: 'Say or type what you want RankFit to log.'});
      return;
    }
    if (transcript.length > 600) {
      res.status(400).json({error: 'Keep voice commands under 600 characters.'});
      return;
    }

    const ai = getAiClient();
    const recentExercises = Array.isArray(ctx.recentExercises)
      ? ctx.recentExercises.filter((x): x is string => typeof x === 'string').slice(0, 25)
      : [];
    const activeChallenges = Array.isArray(ctx.activeChallenges) ? ctx.activeChallenges.slice(0, 15) : [];

    const contextSnapshot = JSON.stringify({
      level: ctx.level ?? 1,
      totalXp: ctx.totalXp ?? 0,
      todayWorkoutName: ctx.todayWorkoutName ?? null,
      todaySets: ctx.todaySets ?? 0,
      todaySteps: ctx.todaySteps ?? 0,
      stepGoal: ctx.stepGoal ?? 10000,
      todayCalories: ctx.todayCalories ?? 0,
      recentExercises,
      activeWeightChallenges: activeChallenges,
      walkingChallenge: ctx.walkingChallenge ?? null,
      dailyQuest: ctx.dailyQuest ?? null,
      weeklyQuest: ctx.weeklyQuest ?? null,
    });

    const systemInstruction = `You are RankFit's hands-free voice assistant. You can execute real actions inside the user's fitness tracker and answer quick questions about their progress.
Current live app state:
${contextSnapshot}

Decide the exact structured actions to apply from the user's spoken request:
1. sets[]: Log workout sets or PRs.
   - If the user says "PR" (e.g. "log my bench press PR 95 kg for 3"), put the set in sets[] with isPr: true.
   - Weight must be in kg (convert lb/lbs to kg rounded to nearest 0.5). Bodyweight = 0.
   - Reuse exact exercise casing from recentExercises when matching. Normalize abbreviations ("rdl" -> "Romanian Deadlift", "ohp" -> "Overhead Press", "bench" -> "Bench Press").
2. completeChallenges[]: Mark challenges or quests complete and grant XP!
   - Match activeWeightChallenges by exercise name: use targetType: "weight", challengeId: exact id from activeWeightChallenges, title: friendly name, exercise, weightKg, reps.
   - If the user says they completed their walking/step challenge, use targetType: "walking", challengeId: walkingChallenge.id (or "walking"), title: walkingChallenge.title || "Weekly walking challenge".
   - If the user says they completed today's daily quest/workout challenge, use targetType: "daily_quest", challengeId: "daily", title: "Daily workout quest".
   - If the user says they completed a challenge NOT in activeWeightChallenges/walking (e.g. "completed my 100 pushup challenge"), use targetType: "custom", challengeId: "", title: clean short challenge title, xpPoints: integer between 20 and 100 (default 50).
   - If the user simply says "I completed the challenge" and there is 1 active incomplete weight challenge, pick that one; otherwise if there's an incomplete walking challenge or multiple weight challenges, ask briefly in spokenReply which one unless context clearly identifies one.
3. meals[]: Log food or meals (estimate realistic calories & macros with estimated: true if not stated).
4. steps: Integer daily step count if user states steps walked (e.g. "walked 10,000 steps").
5. finishWorkout: true if the user says they finished/completed today's workout (awards +50 XP).
6. newStepGoal: Integer daily step goal if user explicitly changes their step goal.
7. newBodyWeightKg: Number if user explicitly updates their bodyweight.
8. lastSetQuery: Exercise name if user asks for their previous/last lift.
9. spokenReply: A short, upbeat, natural 1-sentence response (no markdown, max 160 chars) confirming what you're doing or answering their question.
Never invent fake actions when the user is just asking a question (e.g. "what challenges do I have left?").`;

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      store: false,
      system_instruction: systemInstruction,
      input: transcript,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            sets: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  exercise: {type: 'string'},
                  weightKg: {type: 'number'},
                  reps: {type: 'integer'},
                  isPr: {type: 'boolean'},
                },
                required: ['exercise', 'weightKg', 'reps', 'isPr'],
              },
            },
            completeChallenges: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  targetType: {type: 'string', enum: ['weight', 'walking', 'daily_quest', 'custom']},
                  challengeId: {type: 'string'},
                  title: {type: 'string'},
                  xpPoints: {type: 'integer'},
                },
                required: ['targetType', 'challengeId', 'title', 'xpPoints'],
              },
            },
            meals: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  name: {type: 'string'},
                  category: {type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack']},
                  calories: {type: 'number'},
                  protein: {type: ['number', 'null']},
                  carbohydrates: {type: ['number', 'null']},
                  fat: {type: ['number', 'null']},
                  fiber: {type: ['number', 'null']},
                  estimated: {type: 'boolean'},
                },
                required: ['name', 'category', 'calories', 'estimated'],
              },
            },
            steps: {type: ['integer', 'null']},
            finishWorkout: {type: 'boolean'},
            newStepGoal: {type: ['integer', 'null']},
            newBodyWeightKg: {type: ['number', 'null']},
            lastSetQuery: {type: ['string', 'null']},
            spokenReply: {type: 'string'},
          },
          required: [
            'sets',
            'completeChallenges',
            'meals',
            'steps',
            'finishWorkout',
            'newStepGoal',
            'newBodyWeightKg',
            'lastSetQuery',
            'spokenReply',
          ],
        },
      },
    });

    const parsed = safeParseJson<{
      sets?: Array<{exercise?: string; weightKg?: number; reps?: number; isPr?: boolean}>;
      completeChallenges?: Array<{targetType?: string; challengeId?: string; title?: string; xpPoints?: number}>;
      meals?: Array<{
        name?: string;
        category?: string;
        calories?: number;
        protein?: number | null;
        carbohydrates?: number | null;
        fat?: number | null;
        fiber?: number | null;
        estimated?: boolean;
      }>;
      steps?: number | null;
      finishWorkout?: boolean;
      newStepGoal?: number | null;
      newBodyWeightKg?: number | null;
      lastSetQuery?: string | null;
      spokenReply?: string;
    }>(extractJsonText(interaction));

    const validCategories = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
    const validTargetTypes = new Set(['weight', 'walking', 'daily_quest', 'custom']);
    const toOptMacro = (v: unknown): number | undefined => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 5000 ? Math.round(n * 10) / 10 : undefined;
    };

    const cleanSets = Array.isArray(parsed.sets)
      ? parsed.sets
          .map(s => ({
            exercise: String(s?.exercise ?? '').trim().slice(0, 80),
            weightKg: Number(s?.weightKg ?? 0),
            reps: Math.round(Number(s?.reps ?? 0)),
            isPr: Boolean(s?.isPr),
          }))
          .filter(s => s.exercise.length > 0 && Number.isFinite(s.weightKg) && s.weightKg >= 0 && s.weightKg <= 2000 && s.reps >= 1 && s.reps <= 500)
          .slice(0, 20)
      : [];

    const cleanChallenges = Array.isArray(parsed.completeChallenges)
      ? parsed.completeChallenges
          .map(c => ({
            targetType: validTargetTypes.has(String(c?.targetType)) ? String(c?.targetType) : 'custom',
            challengeId: String(c?.challengeId ?? '').trim().slice(0, 120),
            title: String(c?.title ?? 'Challenge').trim().slice(0, 100),
            xpPoints: Math.max(20, Math.min(100, Math.round(Number(c?.xpPoints ?? 50)))),
          }))
          .slice(0, 5)
      : [];

    const cleanMeals = Array.isArray(parsed.meals)
      ? parsed.meals
          .map(m => ({
            name: String(m?.name ?? '').trim().slice(0, 120),
            category: validCategories.has(String(m?.category)) ? String(m?.category) : 'snack',
            calories: Math.round(Number(m?.calories ?? 0)),
            protein: toOptMacro(m?.protein),
            carbohydrates: toOptMacro(m?.carbohydrates),
            fat: toOptMacro(m?.fat),
            fiber: toOptMacro(m?.fiber),
            estimated: Boolean(m?.estimated ?? true),
          }))
          .filter(m => m.name.length > 0 && Number.isFinite(m.calories) && m.calories > 0 && m.calories <= 30000)
          .slice(0, 10)
      : [];

    const rawSteps = parsed.steps !== null && parsed.steps !== undefined ? Math.round(Number(parsed.steps)) : null;
    const steps = rawSteps !== null && Number.isSafeInteger(rawSteps) && rawSteps >= 0 && rawSteps <= 300000 ? rawSteps : null;

    const rawGoal = parsed.newStepGoal !== null && parsed.newStepGoal !== undefined ? Math.round(Number(parsed.newStepGoal)) : null;
    const newStepGoal = rawGoal !== null && Number.isSafeInteger(rawGoal) && rawGoal >= 500 && rawGoal <= 200000 ? rawGoal : null;

    const rawBw = parsed.newBodyWeightKg !== null && parsed.newBodyWeightKg !== undefined ? Number(parsed.newBodyWeightKg) : null;
    const newBodyWeightKg = rawBw !== null && Number.isFinite(rawBw) && rawBw >= 20 && rawBw <= 350 ? Math.round(rawBw * 10) / 10 : null;

    const lastSetQuery =
      typeof parsed.lastSetQuery === 'string' && parsed.lastSetQuery.trim()
        ? parsed.lastSetQuery.trim().slice(0, 80)
        : null;

    res.json({
      sets: cleanSets,
      completeChallenges: cleanChallenges,
      meals: cleanMeals,
      steps,
      finishWorkout: Boolean(parsed.finishWorkout),
      newStepGoal,
      newBodyWeightKg,
      lastSetQuery,
      spokenReply: String(parsed.spokenReply || 'Done!').trim().slice(0, 240),
    });
  } catch (error) {
    const {status, message} = getUpstreamErrorDetails(error);
    console.error('[/api/ai/voice-assistant] Error:', message);
    res.status(status).json({error: message});
  }
});

async function startServer() {
  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({error: 'API route not found.'});
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RankFit server listening on http://localhost:${PORT}`);
  });
}

startServer().catch(error => {
  console.error('Failed to start RankFit server:', error);
  process.exit(1);
});
