import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { useStore } from './store.jsx';

/*
 * The signed-in customer. Accounts have no passwords: customers sign in with their phone number and a
 * one-time SMS code (the server keeps the session in an HttpOnly cookie). One account per phone number.
 */
const AccountContext = createContext(null);
const SignInDialog = lazy(() => import('../components/SignInDialog.jsx'));

export function AccountProvider({ children }) {
  const [customer, setCustomer] = useState(undefined); // undefined = still checking, null = signed out
  const [dialog, setDialog] = useState(null);           // { phone, reason, resolve }

  useEffect(() => {
    api.account().then(r => setCustomer(r.customer)).catch(() => setCustomer(null));
  }, []);

  /** Open the sign-in dialog; resolves with the customer, or null if they closed it. */
  const signIn = useCallback((opts = {}) => new Promise(resolve => setDialog({ ...opts, resolve })), []);

  const signOut = useCallback(async (all = false) => {
    await api.logout(all).catch(() => {});
    setCustomer(null);
  }, []);

  const finish = c => {
    setCustomer(c);
    dialog?.resolve(c);
    setDialog(null);
  };
  const close = () => {
    dialog?.resolve(null);
    setDialog(null);
  };

  const value = useMemo(() => ({ customer, loading: customer === undefined, signIn, signOut, setCustomer }), [customer, signIn, signOut]);
  return (
    <AccountContext.Provider value={value}>
      {children}
      {dialog && (
        <Suspense fallback={null}>
          <SignInDialog initialPhone={dialog.phone} reason={dialog.reason} onDone={finish} onClose={close} />
        </Suspense>
      )}
    </AccountContext.Provider>
  );
}

export const useAccount = () => useContext(AccountContext);

/**
 * Saved items follow the account: on sign-in this device's list and the account's are merged,
 * then every change is saved, so the website and the app show the same wishlist.
 */
export function WishlistSync() {
  const { customer } = useAccount();
  const { wish, replaceWish } = useStore();
  const merged = useRef(null); // the phone number whose list has been merged on this device
  const latest = useRef(wish);
  latest.current = wish;

  useEffect(() => {
    if (!customer) { merged.current = null; return undefined; }
    if (merged.current === customer.phone) return undefined;
    let alive = true;
    api.wishlist().then(({ items }) => {
      if (!alive) return;
      const all = [...new Set([...items, ...latest.current])];
      merged.current = customer.phone;
      replaceWish(all);
      if (all.length !== items.length) api.saveWishlist(all).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [customer, replaceWish]);

  useEffect(() => {
    if (!customer || merged.current !== customer.phone) return undefined;
    const id = setTimeout(() => api.saveWishlist(wish).catch(() => {}), 600);
    return () => clearTimeout(id);
  }, [wish, customer]);

  return null;
}
