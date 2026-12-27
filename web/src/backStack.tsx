// What the phone's back button does: from a detail screen to its list, from there to the home page, and on the home
// page it leaves the app. The browser's history is kept to at most home → section → detail, however people got around.

import { useContext, useMemo, type ReactNode } from 'react';
import { UNSAFE_NavigationContext as NavigationContext, type Navigator } from 'react-router';

/** Screens opened from a list or a tab. The rest, apart from the home page, are sections. */
const DETAIL = /^\/(apply|pass\/|profile\/|coming-soon|forgot-password)/;

const level = (path: string) => (path === '/' || path === '' ? 0 : DETAIL.test(path) ? 2 : 1);
const here = () => location.hash.slice(1) || '/';
const position = (): number => (history.state as { idx?: number } | null)?.idx ?? 0;

/** An address opened directly (a link, a bookmark) gets the home page underneath. Call before the router starts. */
export function startBackStack() {
  const path = here();
  if (level(path) === 0 || position() > 0) return;
  history.replaceState({ idx: 0 }, '', '#/');
  history.pushState({ idx: 1 }, '', `#${path}`);
}

let leaving = false;

/** Goes back n entries, then runs `then` on the page it lands on. */
function goBack(n: number, then?: () => void) {
  if (leaving) return;
  leaving = true;
  addEventListener(
    'popstate',
    () => {
      leaving = false;
      // After the router has seen the same event.
      if (then) setTimeout(then);
    },
    { once: true },
  );
  history.go(-n);
}

function keepShort(navigator: Navigator): Navigator {
  const open: Navigator['push'] = (to, state, options) => {
    const path = (typeof to === 'string' ? to : (to.pathname ?? here())).split(/[?#]/)[0]!;
    const at = position();
    const replace = () => navigator.replace(to, state, options);
    switch (level(path)) {
      case 0:
        return at > 0 ? goBack(at) : replace();
      case 1:
        if (at === 0) return navigator.push(to, state, options);
        return at > 1 ? goBack(at - 1, () => here() !== path && replace()) : replace();
      default:
        return level(here()) === 2 ? replace() : navigator.push(to, state, options);
    }
  };
  return { ...navigator, createHref: navigator.createHref, go: navigator.go, push: open, replace: open };
}

export function BackStack({ children }: { children: ReactNode }) {
  const context = useContext(NavigationContext);
  const value = useMemo(() => ({ ...context, navigator: keepShort(context.navigator) }), [context]);
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}
