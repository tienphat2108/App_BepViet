import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CustomSelect } from './ui/CustomSelect';
import type { ChatGroup, Language, Recipe } from '../types';
import {
  castPollVote,
  createDinnerPoll,
  formatPollShareText,
  familyDisplay,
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
  const [pollFallbackText, setPollFallbackText] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const shareRunIdRef = useRef(0);
  const [sharingRecipeId, setSharingRecipeId] = useState<string | null>(null);
  const [quickGroupName, setQuickGroupName] = useState('');
  const [pollNotice, setPollNotice] = useState<string | null>(null);

  const validRecipes = useMemo(
    () => recipes.filter((r) => Array.isArray(r.ingredients) && r.ingredients.length > 0),
    [recipes]
  );

  const validRecipeMap = useMemo(
    () => new Map(validRecipes.map((r) => [r.id, r])),
    [validRecipes]
  );

  const effectiveVoterId = state.members.some((m) => m.id === activeVoterId)
    ? activeVoterId
    : (state.members[0]?.id ?? 'member-owner');

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  // Reconcile poll options whenever family members or allergen-filtered recipes change.
  useEffect(() => {
    const poll = state.activePoll;
    if (!poll || poll.options.length === 0) return;
    const hasInvalid = poll.options.some((opt) => !validRecipeMap.has(opt.recipeId));
    if (!hasInvalid) return;

    const usedIds = new Set(
      poll.options.filter((opt) => validRecipeMap.has(opt.recipeId)).map((opt) => opt.recipeId)
    );
    const vnCandidates = validRecipes.filter(
      (r) => (r.cuisineZone === 'vietnam' || r.countryCode === 'VN') && r.category === 'man'
    );
    const fallbackPool = vnCandidates.length > 0 ? [...vnCandidates, ...validRecipes] : validRecipes;

    let replacedCount = 0;
    const nextOptions = poll.options.flatMap((opt) => {
      if (validRecipeMap.has(opt.recipeId)) return [opt];
      replacedCount += 1;
      const replacement = fallbackPool.find((r) => !usedIds.has(r.id));
      if (!replacement) return [];
      usedIds.add(replacement.id);
      return [
        {
          recipeId: replacement.id,
          title: replacement.title,
          titleEn: replacement.titleEn || replacement.title,
          image: replacement.image,
          calories: replacement.calories,
          voterIds: [],
        },
      ];
    });

    if (sharingRecipeId && !validRecipeMap.has(sharingRecipeId)) {
      setSharingRecipeId(null);
    }

    if (replacedCount > 0) {
      setPollNotice(
        isEn
          ? 'Updated poll options to remove dishes conflicting with family dietary restrictions.'
          : 'Đã cập nhật lại bình chọn để loại món không phù hợp với dị ứng của thành viên.'
      );
      onUpdateState({
        ...state,
        activePoll: {
          ...poll,
          options: nextOptions,
          winnerRecipeId:
            poll.winnerRecipeId && validRecipeMap.has(poll.winnerRecipeId)
              ? poll.winnerRecipeId
              : undefined,
        },
      });
    }
  }, [state, validRecipes, validRecipeMap, isEn, onUpdateState, sharingRecipeId]);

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
    const remaining = state.members.filter((m) => m.id !== id);
    if (activeVoterId === id) {
      setActiveVoterId(remaining[0]?.id ?? '');
    }
    const nextPoll = state.activePoll
      ? {
          ...state.activePoll,
          options: state.activePoll.options.map((opt) => ({
            ...opt,
            voterIds: opt.voterIds.filter((voterId) => voterId !== id),
          })),
        }
      : null;
    onUpdateState({
      ...state,
      members: remaining,
      activePoll: nextPoll,
    });
  };

  const handleStartPoll = () => {
    const vnMains = validRecipes.filter(
      (r) => (r.cuisineZone === 'vietnam' || r.countryCode === 'VN') && r.category === 'man'
    );
    const pool = vnMains.length >= 3 ? vnMains : validRecipes;
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    setSharingRecipeId(null);
    setPollNotice(null);
    onUpdateState({
      ...state,
      activePoll: createDinnerPoll(
        shuffled,
        isEn ? 'What should we cook for dinner tonight?' : 'Tối nay cả nhà chọn món chính nào?'
      ),
    });
  };

  const handleVote = (recipeId: string) => {
    if (!state.activePoll || !validRecipeMap.has(recipeId)) return;
    onUpdateState({
      ...state,
      activePoll: castPollVote(state.activePoll, recipeId, effectiveVoterId),
    });
  };

  const handleSwapOption = (optionIndex: number) => {
    if (!state.activePoll) return;
    const existingIds = new Set(state.activePoll.options.map((opt) => opt.recipeId));
    const vnCandidates = validRecipes.filter(
      (r) =>
        !existingIds.has(r.id) &&
        (r.cuisineZone === 'vietnam' || r.countryCode === 'VN') &&
        r.category === 'man'
    );
    const anyCandidates = validRecipes.filter((r) => !existingIds.has(r.id));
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

  useEffect(() => {
    shareRunIdRef.current += 1;
    setPollFallbackText(null);
  }, [state.activePoll, state.members, language]);

  const handleSharePoll = async () => {
    if (!state.activePoll) return;
    const runId = ++shareRunIdRef.current;
    const text = formatPollShareText(state, state.activePoll, language);
    if (navigator.share) {
      try {
        await navigator.share({ title: display.householdName, text });
        if (shareRunIdRef.current === runId) setPollFallbackText(null);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      if (shareRunIdRef.current !== runId) return;
      setPollFallbackText(null);
      setCopied(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      if (shareRunIdRef.current !== runId) return;
      setCopied(false);
      setPollFallbackText(text);
    }
  };

  const resolveOptionRecipe = (recipeId: string): Recipe | null => validRecipeMap.get(recipeId) ?? null;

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

  const validPollOptions = state.activePoll
    ? state.activePoll.options.filter((opt) => validRecipeMap.has(opt.recipeId))
    : [];
  const totalPollVotes = validPollOptions.reduce((sum, opt) => sum + opt.voterIds.length, 0);
  const maxPollVotes = validPollOptions.reduce((max, opt) => Math.max(max, opt.voterIds.length), 0);
  const pollLeaders =
    maxPollVotes > 0 ? validPollOptions.filter((opt) => opt.voterIds.length === maxPollVotes) : [];
  const isPollNoVotes = Boolean(state.activePoll) && totalPollVotes === 0;
  const isPollTie = pollLeaders.length > 1;
  const winner =
    state.activePoll && !isPollNoVotes && !isPollTie && pollLeaders.length === 1
      ? getPollWinner({ ...state.activePoll, options: validPollOptions })
      : null;
  const winnerRecipe = winner ? resolveOptionRecipe(winner.recipeId) : null;
  const canSendToGroups = Boolean(onSendDishToGroup || onCreateGroupAndSendDish);

  const display = familyDisplay(state, language);

  return (
    <section
      aria-label={isEn ? 'Family kitchen workspace' : 'Không gian Bếp Gia Đình'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-50">
            {display.householdName}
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
          {display.members.map((m) => (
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
              aria-label={isEn ? 'Family member name' : 'Tên thành viên gia đình'}
              placeholder={isEn ? 'Add family member name' : 'Thêm tên thành viên (VD: Bé Bông)'}
              className="min-h-11 sm:min-h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs flex-1 min-w-[160px]"
            />
            <input
              type="text"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              aria-label={isEn ? 'Family member role' : 'Vai trò thành viên'}
              placeholder={isEn ? 'Role (optional)' : 'Vai trò (VD: Con nhỏ)'}
              className="min-h-11 sm:min-h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs w-32"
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
                  value={effectiveVoterId}
                  onChange={setActiveVoterId}
                  ariaLabel={isEn ? 'Vote as member' : 'Chọn người bình chọn'}
                  size="sm"
                  align="right"
                  menuMinWidth={170}
                  options={display.members.map((m) => ({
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

          {pollFallbackText && (
            <div
              role="status"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-amber-900 dark:text-amber-100">
                  {isEn
                    ? 'Clipboard access is blocked. Select and copy the poll below:'
                    : 'Trình duyệt chặn sao chép tự động. Chọn nội dung bên dưới để sao chép thủ công:'}
                </p>
                <button
                  type="button"
                  onClick={() => setPollFallbackText(null)}
                  className="min-h-11 px-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-xs font-semibold text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors shrink-0"
                >
                  {isEn ? 'Close' : 'Đóng'}
                </button>
              </div>
              <textarea
                readOnly
                rows={4}
                value={pollFallbackText}
                aria-label={isEn ? 'Dinner poll to copy' : 'Bình chọn bữa tối để sao chép'}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="w-full px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-900 text-xs text-stone-800 dark:text-stone-100 font-mono leading-relaxed resize-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {state.activePoll.options.map((opt, idx) => {
              const liveRecipe = resolveOptionRecipe(opt.recipeId);
              if (!liveRecipe) return null;
              const voted = opt.voterIds.includes(effectiveVoterId);
              const isPickerOpen = sharingRecipeId === opt.recipeId;
              const displayTitle = isEn ? liveRecipe.titleEn || liveRecipe.title : liveRecipe.title;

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

          {pollNotice && (
            <p role="status" className="text-xs font-medium text-amber-700 dark:text-amber-300">
              {pollNotice}
            </p>
          )}

          {validPollOptions.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? 'No compatible dishes remain for the current family dietary restrictions.'
                : 'Không còn món bình chọn nào phù hợp với hạn chế dị ứng hiện tại của gia đình.'}
            </p>
          ) : isPollNoVotes ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {isEn
                ? 'No votes yet. Tap a dish above to cast the first vote.'
                : 'Chưa có phiếu bình chọn nào. Bấm vào một món bên trên để bắt đầu bỏ phiếu.'}
            </p>
          ) : isPollTie ? (
            <p className="text-xs text-amber-700 dark:text-amber-300 font-medium">
              {isEn
                ? `Tied at ${maxPollVotes}-${maxPollVotes} (${pollLeaders
                    .map((o) => {
                      const r = resolveOptionRecipe(o.recipeId);
                      return r ? r.titleEn || r.title : o.titleEn;
                    })
                    .join(' & ')}). Cast another vote or switch a vote to set tonight's dinner.`
                : `Đang hòa ${maxPollVotes}-${maxPollVotes} (${pollLeaders
                    .map((o) => {
                      const r = resolveOptionRecipe(o.recipeId);
                      return r ? r.title : o.title;
                    })
                    .join(' & ')}). Hãy bỏ thêm phiếu hoặc đổi chọn để chốt bữa tối.`}
            </p>
          ) : winnerRecipe ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-stone-600 dark:text-stone-300">
                {isEn ? 'Leading: ' : 'Đang dẫn đầu: '}
                <strong>{isEn ? winnerRecipe.titleEn || winnerRecipe.title : winnerRecipe.title}</strong>
              </span>
              <button
                type="button"
                onClick={() => onApplyWinnerToDinner(winnerRecipe)}
                className="min-h-11 sm:min-h-8 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-xs font-semibold transition-colors"
              >
                {isEn ? 'Set as tonight dinner' : 'Chốt vào bữa tối hôm nay'}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
};
