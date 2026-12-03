import { createContext, Fragment, useCallback, useContext, useState, type ReactNode } from 'react';

const Ctx = createContext<() => void>(() => undefined);

/**
 * Around every provider that loads from storage. After a backup is restored, `reload` remounts
 * them all, so each reads the restored data afresh instead of keeping (and later saving back)
 * what it had in memory. Navigation inside starts again at the first screen.
 */
export function DataRoot({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0);
  const reload = useCallback(() => setGeneration((g) => g + 1), []);
  return <Ctx.Provider value={reload}><Fragment key={generation}>{children}</Fragment></Ctx.Provider>;
}

export const useReloadData = () => useContext(Ctx);
