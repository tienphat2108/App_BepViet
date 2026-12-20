/** Kết nối Trợ lý tự động Bếp Việt tới AI cục bộ TPhase ở phạm vi nấu ăn (scope='cooking'). */

export interface TPhaseCookingReply {
  reply: string;
  mode: string;
  blocked: boolean;
}

const CHAT_ENDPOINT = ((import.meta.env.VITE_TPHASE_CHAT_URL as string | undefined) || '').trim();
const USER_ID_KEY = 'bepviet_tphase_uid_v1';

const IDENTITY_OR_ROLE_RE =
  /(ten (cua )?(ban|may|bot|ai|tro ly) la gi|(ban|may|bot|ai|tro ly) ten (la )?gi|(ban|may|bot|ai) la ai|(ban|may|bot|ai|tro ly) (lam|giup|ho tro) (duoc )?gi|chuc nang cua (ban|bot|ai|tro ly)|what is your name|who are you|what (do|can) you do)/;

function getStableUserId(): string {
  try {
    const existing = localStorage.getItem(USER_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{6,64}$/.test(existing)) return existing;
    const created = `bv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(USER_ID_KEY, created);
    return created;
  } catch {
    return 'bv_guest_local';
  }
}

export function isTPhaseChatConfigured(): boolean {
  return CHAT_ENDPOINT.length > 0;
}

export function isAssistantIdentityQuestion(folded: string): boolean {
  return IDENTITY_OR_ROLE_RE.test(folded);
}

export async function askTPhaseCookingAi(
  message: string,
  userName?: string
): Promise<TPhaseCookingReply | null> {
  if (!CHAT_ENDPOINT) return null;
  try {
    const response = await fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        message,
        scope: 'cooking',
        ai_name: 'Trợ lý tự động Bếp Việt',
        web: false,
        user_id: getStableUserId(),
        agent: {
          name: 'Chuyên gia ẩm thực',
          description: userName ? `Hỗ trợ nấu ăn cho ${userName}` : 'Hỗ trợ nấu ăn Bếp Việt',
        },
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      reply?: unknown;
      mode?: unknown;
      blocked?: unknown;
    };
    if (typeof data?.reply !== 'string' || !data.reply.trim()) return null;
    return {
      reply: data.reply.trim(),
      mode: typeof data.mode === 'string' ? data.mode : 'cooking-knowledge',
      blocked: data.blocked === true,
    };
  } catch {
    return null;
  }
}
