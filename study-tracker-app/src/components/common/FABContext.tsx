import React, { createContext, useContext, useRef, useCallback, ReactNode } from 'react';

type Listener = () => void;

interface FABContextType {
  onFABPress: () => void;
  setFABAction: (action: (() => void) | null) => void;
  isFabVisible: () => boolean;
  onVisibilityChange: (cb: Listener) => () => void;
}

const FABContext = createContext<FABContextType>({
  onFABPress: () => {},
  setFABAction: () => {},
  isFabVisible: () => true,
  onVisibilityChange: () => () => {},
});

export const useFAB = () => useContext(FABContext);

export function FABProvider({ children }: { children: ReactNode }) {
  const actionRef = useRef<(() => void) | null>(null);
  const visibleRef = useRef(true);
  const listenersRef = useRef(new Set<Listener>());

  const onFABPress = useCallback(() => {
    actionRef.current?.();
  }, []);

  const isFabVisible = useCallback(() => visibleRef.current, []);

  const onVisibilityChange = useCallback((cb: Listener) => {
    listenersRef.current.add(cb);
    return () => { listenersRef.current.delete(cb); };
  }, []);

  const setFABAction = useCallback((action: (() => void) | null) => {
    actionRef.current = action;
    const next = action !== null;
    if (visibleRef.current !== next) {
      visibleRef.current = next;
      listenersRef.current.forEach(cb => cb());
    }
  }, []);

  return (
    <FABContext.Provider value={{ onFABPress, setFABAction, isFabVisible, onVisibilityChange }}>
      {children}
    </FABContext.Provider>
  );
}
