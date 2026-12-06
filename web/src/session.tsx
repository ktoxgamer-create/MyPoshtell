import { createContext, useContext } from 'react';
import type { Me } from '../../shared/types.ts';

export interface Session {
  user: Me;
  setUser: (user: Me | null) => void;
  signOut: () => Promise<void>;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside SessionContext');
  return session;
}
