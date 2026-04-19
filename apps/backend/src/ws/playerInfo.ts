import { getGuestByPlayerId } from '../guestSessions.js';
import { getUserById } from '../auth.js';

export async function resolvePlayerInfo(playerId: string): Promise<{ id: string; nickname: string; isGuest: boolean }> {
  const guest = getGuestByPlayerId(playerId);
  if (guest) return { id: playerId, nickname: guest.nickname, isGuest: true };

  const user = await getUserById(playerId);
  if (user) return { id: playerId, nickname: user.nickname, isGuest: false };

  return { id: playerId, nickname: 'Unknown', isGuest: true };
}
