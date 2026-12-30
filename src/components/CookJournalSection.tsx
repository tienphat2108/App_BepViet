import React, { useEffect, useRef, useState } from 'react';
import type { Language } from '../types';
import { deleteCook, loadJournal, mastery, outcomes, recordCook, reminder, type CookEntry } from '../services/cookJournal';
import { CustomSelect } from './ui/CustomSelect';

interface Props {
  userId?: string;
  recipeId: string;
  servings: number;
  language: Language;
}

export function CookJournalSection({ userId, recipeId, servings, language }: Props) {
  const en = language === 'en';
  const [entries, setEntries] = useState(() => loadJournal(userId, recipeId));
  const [taste, setTaste] = useState<CookEntry['tasteOutcome']>('balanced');
  const [error, setError] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const firstMountRef = useRef(true);
  useEffect(() => {
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }
    setEntries(loadJournal(userId, recipeId));
    setTaste('balanced');
    setError(false);
    setConfirmDeleteId(null);
  }, [userId, recipeId]);
  const labels = en
    ? ['Balanced', 'Too salty', 'Too bland', 'Too spicy', 'Overcooked', 'Undercooked']
    : ['Vừa vị', 'Quá mặn', 'Quá nhạt', 'Quá cay', 'Quá lửa', 'Chưa chín'];
  const ranks = en
    ? { none: 'Not cooked yet', beginner: 'Beginner', familiar: 'Familiar', signature: 'Signature dish' }
    : { none: 'Chưa nấu', beginner: 'Mới thử', familiar: 'Quen tay', signature: 'Món tủ' };
  const note = reminder(entries ?? []);
  const failed = en ? 'Cannot access journal storage.' : 'Không thể đọc hoặc lưu nhật ký.';
  if (!entries) return <p role="alert">{failed}</p>;
  return <section className="my-3 rounded-2xl bg-amber-50 p-3 text-sm text-stone-900 dark:bg-stone-800 dark:text-stone-100">
    {note && <p className="mb-2 break-words"><strong>{en ? 'Previous tip' : 'Lần trước bạn dặn'}</strong> - {note}</p>}
    <details>
      <summary className="cursor-pointer py-2 font-semibold">
        {en ? 'Cook journal' : 'Nhật ký nấu ăn'} ({entries.length}) · {ranks[mastery(entries)]}
      </summary>
      <form className="space-y-3 py-2" onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const next = recordCook(userId, { recipeId, servings, rating: Number(data.get('rating')),
          tasteOutcome: taste, nextTimeNote: String(data.get('note')).trim() });
        setError(!next);
        if (!next) return;
        setEntries(next);
        form.reset();
        setTaste('balanced');
      }}>
        <fieldset>
          <legend>{en ? 'Your rating' : 'Đánh giá'}</legend>
          {[1,2,3,4,5].map(n => <label key={n} className="inline-flex min-h-11 w-1/5 items-center justify-center gap-1">
            <input type="radio" name="rating" required value={n} />{n}★
          </label>)}
        </fieldset>
        <CustomSelect ariaLabel={en ? 'Outcome' : 'Cảm nhận'} value={taste} onChange={setTaste}
          options={outcomes.map((value,i) => ({ value, label: labels[i] }))} />
        <textarea name="note" maxLength={500} aria-label={en ? 'Next time' : 'Lần sau'}
          placeholder={en ? 'What would you change next time?' : 'Lần sau bạn muốn chỉnh gì?'}
          className="w-full rounded-xl p-3 dark:bg-stone-900" />
        <button type="submit" className="rounded-xl bg-amber-400 p-3 font-semibold text-stone-950">
          {en ? 'Log this cook' : 'Lưu lần nấu'} · {servings} {en ? 'servings' : 'phần'}
        </button>
        {error && <p role="alert">{failed}</p>}
      </form>
      <ol aria-live="polite" className="max-h-60 divide-y overflow-y-auto">
        {entries.map(e => <li key={e.id} className="break-words py-2">
          <time dateTime={e.cookedAt}>{new Date(e.cookedAt).toLocaleString(language)}</time>
          {' · '}{e.rating}★ · {labels[outcomes.indexOf(e.tasteOutcome)]} · {e.servings} {en ? 'servings' : 'phần'}
          <p>{e.nextTimeNote}</p>
          {confirmDeleteId === e.id ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="min-h-11 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                onClick={() => {
                  const next = deleteCook(userId, recipeId, e.id);
                  setError(!next);
                  if (next) setEntries(next);
                  setConfirmDeleteId(null);
                }}
              >
                {en ? 'Confirm delete' : 'Xác nhận xóa'}
              </button>
              <button
                type="button"
                className="min-h-11 rounded-lg border border-stone-300 px-3 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:border-stone-600 dark:text-stone-200 dark:hover:bg-stone-700"
                onClick={() => setConfirmDeleteId(null)}
              >
                {en ? 'Cancel' : 'Hủy'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="min-h-11 text-rose-700 underline dark:text-rose-300"
              aria-label={(en ? 'Delete cook ' : 'Xóa lần nấu ') + new Date(e.cookedAt).toLocaleString(language)}
              onClick={() => setConfirmDeleteId(e.id)}
            >
              {en ? 'Delete cook' : 'Xóa lần nấu'}
            </button>
          )}
        </li>)}
      </ol>
    </details>
  </section>;
}
