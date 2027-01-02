import { getCloudClient } from './cloudSync';
import { AI_CHAT_CONSENT_KEY } from '../data/privacy';

export interface TPhaseCookingReply {
  reply: string;
  mode: string;
  blocked: boolean;
}

const IDENTITY_OR_ROLE_RE =
  /(ten (cua )?(ban|may|bot|ai|tro ly) la gi|(ban|may|bot|ai|tro ly) ten (la )?gi|(ban|may|bot|ai) la ai|(ban|may|bot|ai|tro ly) (lam|giup|ho tro) (duoc )?gi|chuc nang cua (ban|bot|ai|tro ly)|what is your name|who are you|what (do|can) you do)/;

export function hasChatConsent(account?: string): boolean {
  try {
    return !!account && localStorage.getItem(AI_CHAT_CONSENT_KEY) === account;
  } catch {
    return false;
  }
}

export function isAssistantIdentityQuestion(folded: string): boolean {
  return IDENTITY_OR_ROLE_RE.test(folded);
}

export async function askTPhaseCookingAi(
  message: string, account: string, signal: AbortSignal,
): Promise<TPhaseCookingReply | null> {
  if ([...message].length > 600 || !hasChatConsent(account)) return null;
  try {
    const client = await getCloudClient();
    const { data: { session } } = await client.auth.getSession();
    if (session?.user.id !== account || !session.access_token || !hasChatConsent(account)) return null;
    const response = await fetch('/api/tphase-chat', {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ message }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
    });
    if (!response.ok) return null;
    const { reply, mode, blocked } = await response.json();
    if (typeof reply !== 'string' || !reply.trim() || typeof mode !== 'string' ||
        typeof blocked !== 'boolean' || signal.aborted || !hasChatConsent(account)) return null;
    return { reply: reply.trim(), mode, blocked };
  } catch {
    return null;
  }
}
