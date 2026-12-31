import { useCallback, useEffect, useRef, useState } from 'react';
import type { Recipe } from '../types';
import { getCloudClient, isCloudConfigured } from '../services/cloudSync';
import { notify } from '../services/notifications';

type Action = 'submit' | 'approve' | 'reject' | 'withdraw';
type Row = { revision: string; item: Recipe };
const MAX_COMMUNITY_ITEMS = 1000;

function fromRow(row: Row): Recipe {
  return { ...row.item, serverRevision: row.revision };
}

export function useCommunityServer(account: string | null, tab: string) {
  const section = ['community','profile','admin','my-recipes','discover'].includes(tab) ? tab : '';
  const [snapshot, setSnapshot] = useState<{ account: string | null; items: Recipe[] }>();
  const generation = useRef(0);
  const active = useRef(account);
  active.current = account;
  const failed = useRef(false);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async (manual = false) => {
    if (!isCloudConfigured) return;
    if (!manual && inFlightRef.current) return;
    if (manual) failed.current = false;
    inFlightRef.current = true;
    const run = ++generation.current;
    try {
      const client = await getCloudClient();
      const { data } = await client.auth.getSession();
      if ((data.session?.user.id ?? null) !== account) throw new Error('Session changed');
      const items: Recipe[] = [];
      for (; items.length < MAX_COMMUNITY_ITEMS;) {
        const { data: rows, error } = await client.from('community_items')
          .select('revision,item').order('id').range(items.length, items.length + 49);
        if (run !== generation.current) return;
        if (error) throw error;
        items.push(...rows.map(fromRow));
        if (rows.length < 50) break;
      }
      if (run !== generation.current) return;
      failed.current = false;
      setSnapshot({ account, items });
    } catch {
      if (run !== generation.current || failed.current) return;
      failed.current = true;
      notify('community', {
        titleVi: 'Chưa cập nhật được Cộng đồng', titleEn: 'Community unavailable',
        bodyVi: 'Hãy kiểm tra kết nối và tải lại trước khi duyệt.', bodyEn: 'Check your connection and refresh before reviewing.',
        tone: 'warning',
      }, true);
    } finally {
      if (run === generation.current) inFlightRef.current = false;
    }
  }, [account]);

  useEffect(() => {
    if (!isCloudConfigured) return;
    if (section) void refresh();
    const reload = () => { if (!document.hidden) void refresh(); };
    window.addEventListener('focus', reload);
    window.addEventListener('online', reload);
    return () => {
      generation.current++;
      inFlightRef.current = false;
      window.removeEventListener('focus', reload);
      window.removeEventListener('online', reload);
    };
  }, [refresh, section]);

  const change = useCallback(async (action: Action, recipe: Recipe, reason?: string) => {
    if (!isCloudConfigured) return true;
    let withdrawalUnconfirmed = false;
    try {
      const client = await getCloudClient();
      const { data: session } = await client.auth.getSession();
      if (!account || session.session?.user.id !== account || active.current !== account) throw new Error('Session changed');
      // A lost response does not prove that PostgreSQL rolled back the deletion.
      withdrawalUnconfirmed = action === 'withdraw';
      const { data, error, status } = await client.rpc('change_community_item', {
        action, item_id: recipe.id, expected: recipe.serverRevision ?? null,
        payload: action === 'submit' ? {
          ...recipe, author: { name: recipe.author.name }, comments: [], moderationNote: undefined,
          postType: recipe.postType ?? 'recipe', isPrivate: false,
        } : null,
        reason,
      });
      if (error) {
        if (status >= 400 && status < 500 && status !== 408) withdrawalUnconfirmed = false;
        throw error;
      }
      if (active.current !== account) return null;
      generation.current++;
      const saved = action === 'withdraw' ? null : fromRow(Array.isArray(data) ? data[0] : data);
      setSnapshot(prev => {
        const items = prev?.account === account ? prev.items.filter(r => r.id !== recipe.id) : [];
        return { account, items: saved ? [saved, ...items] : items };
      });
      void refresh();
      return true;
    } catch {
      if (active.current === account) {
        notify('community', {
          titleVi: 'Chưa xác nhận được thay đổi', titleEn: 'Change not confirmed',
          bodyVi: 'Kiểm tra kết nối và phiên bản mới nhất của bài trước khi thử lại.',
          bodyEn: 'Check the connection and latest version before retrying.', tone: 'warning',
        }, true);
        void refresh();
      }
      return withdrawalUnconfirmed ? null : false;
    }
  }, [account, refresh]);

  const ready = !isCloudConfigured || snapshot?.account === account;
  return { items: snapshot?.account === account ? snapshot.items : undefined, ready, change, refresh };
}
