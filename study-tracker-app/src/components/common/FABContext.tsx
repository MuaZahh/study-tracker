import React, { createContext, useContext, useRef, useCallback, ReactNode } from 'react';
import { makeMutable } from 'react-native-reanimated';

type Listener = () => void;

/** Shared mutable value — readable from both JS and UI threads.
 *  TabBar reads this directly in useAnimatedStyle, subjects screen writes it. */
export const tabBarTranslateY = makeMutable(0);

interface FABContextType {
  onFABPress: () => void;
  setFABAction: (action: (() => void) | null) => void;
  isFabVisible: () => boolean;
  onVisibilityChange: (cb: Listener) => () => void;
  setTabBarHidden: (hidden: boolean) => void;
}

const FABContext = createContext<FABContextType>({
  onFABPress: () => {},
  setFABAction: () => {},
  isFabVisible: () => true,
  onVisibilityChange: () => () => {},
  setTabBarHidden: () => {},
});

export const useFAB = () => useContext(FABContext);

export function FABProvider({ children }: { children: ReactNode }) {
  const actionRef = useRef<(() => void) | null>(null);
  const visibleRef = useRef(true);
  const listenersRef = useRef(new Set<Listener>());
  const tabBarHiddenRef = useRef(false);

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

  const setTabBarHidden = useCallback((hidden: boolean) => {
    if (tabBarHiddenRef.current !== hidden) {
      tabBarHiddenRef.current = hidden;
      // Write directly to the shared mutable — TabBar picks it up via useAnimatedStyle
      tabBarTranslateY.value = hidden ? 120 : 0;
    }
  }, []);

  return (
    <FABContext.Provider value={{ onFABPress, setFABAction, isFabVisible, onVisibilityChange, setTabBarHidden }}>
      {children}
    </FABContext.Provider>
  );
}
