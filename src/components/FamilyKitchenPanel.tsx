import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CustomSelect } from './ui/CustomSelect';
import type { ChatGroup, Language, Recipe } from '../types';
import {
  castPollVote,
  createDinnerPoll,
  formatPollShareText,
  getPollWinner,
  replacePollOption,
  type FamilyKitchenState,
} from '../services/familyKitchen';

interface FamilyKitchenPanelProps {
  state: FamilyKitchenState;
  recipes: Recipe[];
  language: Language;
  onUpdateState: (next: FamilyKitchenState) => void;
  onApplyWinnerToDinner: (recipe: Recipe) => void;
  chatGroups?: ChatGroup[];
  onSendDishToGroup?: (groupId: string, recipe: Recipe) => void;
  onCreateGroupAndSendDish?: (groupName: string, recipe: Recipe) => void;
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
  chatGroups = [],
  onSendDishToGroup,
  onCreateGroupAndSendDish,
}) => {
  const isEn = language === 'en';
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newAllergens, setNewAllergens] = useState<string[]>([]);
  const [activeVoterId, setActiveVoterId] = useState(state.members[0]?.id ?? 'member-owner');
  const [copied, setCopied] = useState(false);
  const [sharingRecipeId, setSharingRecipeId] = useState<string | null>(null);
  const [quickGroupName, setQuickGroupName] = useState('');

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
    setSharingRecipeId(null);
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

  const handleSwapOption = (optionIndex: number) => {
    if (!state.activePoll) return;
    const existingIds = new Set(state.activePoll.options.map((opt) => opt.recipeId));
    const vnCandidates = recipes.filter(
      (r) =>
        !existingIds.has(r.id) &&
        (r.cuisineZone === 'vietnam' || r.countryCode === 'VN') &&
        r.category === 'man'
    );
    const anyCandidates = recipes.filter((r) => !existingIds.has(r.id));
    const pool = vnCandidates.length > 0 ? vnCandidates : anyCandidates;
    if (pool.length === 0) return;

    const replacement = pool[Math.floor(Math.random() * pool.length)];
    if (!replacement) return;

    const replacedId = state.activePoll.options[optionIndex]?.recipeId;
    if (sharingRecipeId === replacedId) {
      setSharingRecipeId(null);
    }

    onUpdateState({
      ...state,
      activePoll: replacePollOption(state.activePoll, optionIndex, replacement),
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

  const resolveOptionRecipe = (recipeId: string): Recipe | null => {
    const found = recipes.find((r) => r.id === recipeId);
    if (found) return found;
    const opt = state.activePoll?.options.find((o) => o.recipeId === recipeId);
    if (!opt) return null;
    return {
      id: opt.recipeId,
      title: opt.title,
      titleEn: opt.titleEn,
      description: '',
      descriptionEn: '',
      category: 'man',
      mealTime: 'toi',
      prepTimeMinutes: 10,
      cookTimeMinutes: 20,
      servings: 2,
      calories: opt.calories,
      protein: 20,
      carbs: 20,
      fat: 10,
      difficulty: 'easy',
      region: 'all',
      image: opt.image,
      ingredients: [],
      steps: [],
      author: {
        name: 'Bếp Việt',
        avatar: '',
      },
      likesCount: 0,
      comments: [],
      tags: [],
    };
  };

  const sharingRecipe = sharingRecipeId ? resolveOptionRecipe(sharingRecipeId) : null;

  const handleCreateAndSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sharingRecipe || !onCreateGroupAndSendDish) return;
    const name = quickGroupName.trim();
    if (!name) return;
    onCreateGroupAndSendDish(name, sharingRecipe);
    setQuickGroupName('');
    setSharingRecipeId(null);
  };

  const winner = state.activePoll ? getPollWinner(state.activePoll) : null;
  const winnerRecipe = winner ? resolveOptionRecipe(winner.recipeId) : null;
  const canSendToGroups = Boolean(onSendDishToGroup || onCreateGroupAndSendDish);

  return (
    <section
      aria-label={isEn ? 'Family kitchen workspace' : 'Không gian Bếp Gia Đình'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        <button
          type="button"
          onClick={handleStartPoll}
          className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
        >
          {isEn ? 'New dinner poll' : 'Tạo bình chọn tối nay'}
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
                        ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {isEn ? a.en : a.vi}
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
            >
              {isEn ? 'Add' : 'Thêm'}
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
                <CustomSelect
                  value={activeVoterId}
                  onChange={setActiveVoterId}
                  ariaLabel={isEn ? 'Vote as member' : 'Chọn người bình chọn'}
                  size="sm"
                  align="right"
                  menuMinWidth={170}
                  options={state.members.map((m) => ({
                    value: m.id,
                    label: isEn ? `Vote as ${m.name}` : `Bình chọn: ${m.name}`,
                  }))}
                  buttonClassName="h-8 px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-medium text-stone-800 dark:text-stone-200"
                />
              )}
              <button
                type="button"
                onClick={handleSharePoll}
                className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                {copied ? (isEn ? 'Copied' : 'Đã chép') : (isEn ? 'Copy poll' : 'Sao chép bình chọn')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {state.activePoll.options.map((opt, idx) => {
              const voted = opt.voterIds.includes(activeVoterId);
              const isPickerOpen = sharingRecipeId === opt.recipeId;
              const liveRecipe = recipes.find((r) => r.id === opt.recipeId);
              const displayTitle = liveRecipe
                ? isEn
                  ? liveRecipe.titleEn || liveRecipe.title
                  : liveRecipe.title
                : isEn
                  ? opt.titleEn
                  : opt.title;

              return (
                <div
                  key={`${opt.recipeId}-${idx}`}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 transition-colors ${
                    voted
                      ? 'bg-stone-100 dark:bg-stone-800 border-stone-900 dark:border-stone-100'
                      : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleVote(opt.recipeId)}
                    className="text-left w-full"
                  >
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 line-clamp-1">
                      {displayTitle}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                      <span>{opt.calories} kcal</span>
                      <span className="font-semibold text-stone-900 dark:text-stone-100">
                        {opt.voterIds.length} {isEn ? 'votes' : 'phiếu'}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-stone-200/80 dark:border-stone-700/80">
                    <button
                      type="button"
                      onClick={() => handleSwapOption(idx)}
                      className="flex-1 h-7 px-2 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-[11px] font-semibold text-stone-800 dark:text-stone-200 transition-colors"
                    >
                      {isEn ? 'Swap dish' : 'Đổi món'}
                    </button>
                    {canSendToGroups && (
                      <button
                        type="button"
                        onClick={() =>
                          setSharingRecipeId((prev) => (prev === opt.recipeId ? null : opt.recipeId))
                        }
                        className={`flex-1 h-7 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                          isPickerOpen
                            ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                            : 'border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200'
                        }`}
                      >
                        {isEn ? 'Send to group' : 'Gửi vào nhóm'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Inline Group Picker for Sending a Dish to Messages */}
          {sharingRecipe && canSendToGroups && (
            <div className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {isEn
                    ? `Send "${sharingRecipe.titleEn || sharingRecipe.title}" to a message group`
                    : `Gửi món "${sharingRecipe.title}" lên nhóm trong Tin nhắn`}
                </p>
                <button
                  type="button"
                  onClick={() => setSharingRecipeId(null)}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                >
                  {isEn ? 'Close' : 'Đóng'}
                </button>
              </div>

              {chatGroups.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {chatGroups.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        onSendDishToGroup?.(group.id, sharingRecipe);
                        setSharingRecipeId(null);
                      }}
                      className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                    >
                      {group.name} ({group.members.length})
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  {isEn
                    ? 'You have no chat groups yet. Create one below to send this dish immediately.'
                    : 'Bạn chưa có nhóm nào trong Tin nhắn. Tạo nhanh nhóm mới bên dưới để gửi món ngay.'}
                </p>
              )}

              {onCreateGroupAndSendDish && (
                <form onSubmit={handleCreateAndSend} className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={quickGroupName}
                    onChange={(e) => setQuickGroupName(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Or create new group (e.g., Family Dinner)...'
                        : 'Hoặc tạo nhóm mới (VD: Bếp nhà mình)...'
                    }
                    className="h-8 px-3 rounded-lg border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-xs flex-1 min-w-[200px]"
                  />
                  <button
                    type="submit"
                    disabled={!quickGroupName.trim()}
                    className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-stone-900 text-xs font-semibold transition-colors"
                  >
                    {isEn ? 'Create group & send' : 'Tạo nhóm & gửi'}
                  </button>
                </form>
              )}
            </div>
          )}

          {winnerRecipe && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-stone-600 dark:text-stone-300">
                {isEn ? 'Leading: ' : 'Đang dẫn đầu: '}
                <strong>{isEn ? winnerRecipe.titleEn || winnerRecipe.title : winnerRecipe.title}</strong>
              </span>
              <button
                type="button"
                onClick={() => onApplyWinnerToDinner(winnerRecipe)}
                className="h-8 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
              >
                {isEn ? 'Set as tonight dinner' : 'Chốt vào bữa tối hôm nay'}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
