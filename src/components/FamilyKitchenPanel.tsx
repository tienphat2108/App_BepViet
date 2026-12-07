import React, { useState } from 'react';
import { Users, Plus, Vote, Share2, CheckCircle2, Trash2, Copy, Check } from 'lucide-react';
import type { Language, Recipe } from '../types';
import {
  castPollVote,
  createDinnerPoll,
  formatPollShareText,
  getPollWinner,
  type FamilyKitchenState,
} from '../services/familyKitchen';

interface FamilyKitchenPanelProps {
  state: FamilyKitchenState;
  recipes: Recipe[];
  language: Language;
  onUpdateState: (next: FamilyKitchenState) => void;
  onApplyWinnerToDinner: (recipe: Recipe) => void;
}

const QUICK_ALLERGENS = [
  { id: 'seafood', vi: 'Hải sản', en: 'Seafood' },
  { id: 'dairy', vi: 'Sữa', en: 'Dairy' },
  { id: 'nuts', vi: 'Đậu phộng', en: 'Nuts' },
  { id: 'eggs', vi: 'Trứng', en: 'Eggs' },
];

export const FamilyKitchenPanel: React.FC<FamilyKitchenPanelProps> = ({
  state,
  recipes,
  language,
  onUpdateState,
  onApplyWinnerToDinner,
}) => {
  const isEn = language === 'en';
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newAllergens, setNewAllergens] = useState<string[]>([]);
  const [activeVoterId, setActiveVoterId] = useState(state.members[0]?.id ?? 'member-owner');
  const [copied, setCopied] = useState(false);

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || state.members.length >= 6) return;
    const member = {
      id: `member-${Date.now()}`,
      name: newName.trim(),
      roleLabel: newRole.trim() || (isEn ? 'Family member' : 'Thành viên'),
      allergens: newAllergens,
    };
    onUpdateState({
      ...state,
      members: [...state.members, member],
    });
    setNewName('');
    setNewRole('');
    setNewAllergens([]);
  };

  const handleRemoveMember = (id: string) => {
    if (state.members.length <= 1) return;
    onUpdateState({
      ...state,
      members: state.members.filter((m) => m.id !== id),
    });
  };

  const handleStartPoll = () => {
    const vnMains = recipes.filter(
      (r) => (r.cuisineZone === 'vietnam' || r.countryCode === 'VN') && r.category === 'man'
    );
    const pool = vnMains.length >= 3 ? vnMains : recipes;
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    onUpdateState({
      ...state,
      activePoll: createDinnerPoll(
        shuffled,
        isEn ? 'What should we cook for dinner tonight?' : 'Tối nay cả nhà chọn món chính nào?'
      ),
    });
  };

  const handleVote = (recipeId: string) => {
    if (!state.activePoll) return;
    onUpdateState({
      ...state,
      activePoll: castPollVote(state.activePoll, recipeId, activeVoterId),
    });
  };

  const handleSharePoll = async () => {
    if (!state.activePoll) return;
    const text = formatPollShareText(state, state.activePoll);
    try {
      if (navigator.share) {
        await navigator.share({ title: state.householdName, text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const winner = state.activePoll ? getPollWinner(state.activePoll) : null;
  const winnerRecipe = winner ? recipes.find((r) => r.id === winner.recipeId) : null;

  return (
    <section
      aria-label={isEn ? 'Family kitchen workspace' : 'Không gian Bếp Gia Đình'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-600" />
          <div>
            <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-50">
              {state.householdName}
            </h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {isEn
                ? `${state.members.length}/6 members - Invite code: ${state.inviteCode}`
                : `${state.members.length}/6 thành viên - Mã nhóm bếp: ${state.inviteCode}`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleStartPoll}
          className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
        >
          <Vote className="w-3.5 h-3.5" />
          <span>{isEn ? 'New dinner poll' : 'Tạo bình chọn tối nay'}</span>
        </button>
      </div>

      {/* Members & Combined Allergens */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {state.members.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 text-xs"
            >
              <span className="font-semibold text-stone-800 dark:text-stone-100">{m.name}</span>
              <span className="text-stone-500 dark:text-stone-400">({m.roleLabel})</span>
              {m.allergens.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-medium">
                  {isEn ? 'Avoids' : 'Kiêng'}: {m.allergens.length}
                </span>
              )}
              {state.members.length > 1 && m.id !== 'member-owner' && (
                <button
                  type="button"
                  onClick={() => handleRemoveMember(m.id)}
                  aria-label={isEn ? 'Remove member' : 'Xóa thành viên'}
                  className="text-stone-400 hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {state.members.length < 6 && (
          <form onSubmit={handleAddMember} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={isEn ? 'Add family member name' : 'Thêm tên thành viên (VD: Bé Bông)'}
              className="h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs flex-1 min-w-[160px]"
            />
            <input
              type="text"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder={isEn ? 'Role (optional)' : 'Vai trò (VD: Con nhỏ)'}
              className="h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs w-32"
            />
            <div className="flex items-center gap-1">
              {QUICK_ALLERGENS.map((a) => {
                const active = newAllergens.includes(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() =>
                      setNewAllergens((prev) =>
                        prev.includes(a.id) ? prev.filter((x) => x !== a.id) : [...prev, a.id]
                      )
                    }
                    className={`h-8 px-2 rounded-lg border text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-400 text-rose-700 dark:text-rose-300'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-500'
                    }`}
                  >
                    {isEn ? a.en : a.vi}
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              className="h-9 px-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1 hover:bg-amber-100 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'Add' : 'Thêm'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Active Dinner Poll */}
      {state.activePoll && (
        <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-stone-800 dark:text-stone-100">
              {state.activePoll.question}
            </p>
            <div className="flex items-center gap-2">
              {state.members.length > 1 && (
                <select
                  value={activeVoterId}
                  onChange={(e) => setActiveVoterId(e.target.value)}
                  aria-label={isEn ? 'Vote as member' : 'Chọn người bình chọn'}
                  className="h-8 px-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                >
                  {state.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isEn ? `Vote as ${m.name}` : `Bình chọn: ${m.name}`}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleSharePoll}
                className="h-8 px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? <Share2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isEn ? 'Copied' : 'Đã chép') : (isEn ? 'Share' : 'Gửi cả nhà')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {state.activePoll.options.map((opt) => {
              const voted = opt.voterIds.includes(activeVoterId);
              return (
                <button
                  key={opt.recipeId}
                  type="button"
                  onClick={() => handleVote(opt.recipeId)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    voted
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500'
                      : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700 hover:border-amber-400'
                  }`}
                >
                  <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 line-clamp-1">
                    {isEn ? opt.titleEn : opt.title}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                    <span>{opt.calories} kcal</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {opt.voterIds.length} {isEn ? 'votes' : 'phiếu'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {winnerRecipe && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-xs text-stone-600 dark:text-stone-300">
                {isEn ? 'Leading: ' : 'Đang dẫn đầu: '}
                <strong>{isEn ? winnerRecipe.titleEn || winnerRecipe.title : winnerRecipe.title}</strong>
              </span>
              <button
                type="button"
                onClick={() => onApplyWinnerToDinner(winnerRecipe)}
                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Set as tonight dinner' : 'Chốt vào bữa tối hôm nay'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
