import { paths } from '../data/cookingAcademy';

type Lesson = typeof paths[number]['lessons'][number];
type Progress = Record<string, number>;
const lessons = paths.flatMap(p => p.lessons);
const oldAnswers: Progress = {
  cut: 0, prep: 1, taste: 1, sear: 0, tofu: 1, garlic: 0,
  braise: 1, reduce: 0, fish: 0, clear: 1, sour: 0, egg: 1,
};

export function loadProgress(userId = 'guest'): Progress | null {
  try {
    const saved = localStorage.getItem('academy:v2:' + userId);
    return parseProgress(saved ?? localStorage.getItem('academy:' + userId) ?? '{}', saved === null);
  } catch { return null; }
}

export function parseProgress(raw: string, legacy = false): Progress | null {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const progress: Progress = {};
    for (const [id, choice] of Object.entries(data)) {
      const lesson = lessons.find(l => l.id === id);
      if (!lesson || typeof choice !== 'number' || !Number.isInteger(choice) ||
        choice < 0 || choice >= (legacy ? 2 : lesson.options.length)) return null;
      // Old wrong choices refer to distractors that no longer exist.
      if (!legacy) progress[id] = choice;
      else if (choice === oldAnswers[id]) progress[id] = lesson.answer;
    }
    return progress;
  } catch { return null; }
}

export function saveAnswer(userId: string | undefined, lesson: Lesson, choice: number) {
  const data = loadProgress(userId);
  if (!data || !Number.isInteger(choice) || !lesson.options[choice]) return null;
  data[lesson.id] = choice;
  try {
    localStorage.setItem('academy:v2:' + (userId ?? 'guest'), JSON.stringify(data));
    return data;
  } catch { return null; }
}

export function percent(lessons: Lesson[], data: Progress) {
  if (!lessons.length) return 0;
  return Math.round(100 * lessons.filter(l => data[l.id] === l.answer).length / lessons.length);
}

export function level(data: Progress) {
  return 1 + paths.filter(p => percent(p.lessons, data) === 100).length;
}
