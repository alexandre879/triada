import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from './api';

/*
 * The signed-in customer. One account per phone number; signing in = a one-time SMS code.
 * The app keeps the device token in secure storage and sends it as a Bearer token.
 */
const AuthContext = createContext(null);

export const formatPhone = p => (p || '').replace(/^\+995(\d{3})(\d{2})(\d{2})(\d{2})$/, '+995 $1 $2 $3 $4');

export function AuthProvider({ children }) {
  const [customer, setCustomer] = useState(undefined); // undefined = checking, null = signed out

  const refresh = useCallback(async () => {
    if (!(await tokenStore.get())) { setCustomer(null); return; }
    try {
      setCustomer((await api.account()).customer);
    } catch (err) {
      if (err.status === 401) { await tokenStore.clear(); setCustomer(null); }
      else setCustomer(c => (c === undefined ? null : c)); // offline: keep what we know
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(async () => { await tokenStore.clear(); setCustomer(null); });
    tokenStore.get()
      .then(token => (token ? api.account().then(r => setCustomer(r.customer)) : setCustomer(null)))
      .catch(async err => {
        if (err.status === 401) await tokenStore.clear();
        setCustomer(null);
      });
  }, []);

  const verify = useCallback(async (phone, code) => {
    const res = await api.verifyCode(phone, code);
    await tokenStore.set(res.token);
    setCustomer(res.customer);
    return res.customer;
  }, []);

  const signOut = useCallback(async () => {
    await api.logout().catch(() => {});
    await tokenStore.clear();
    setCustomer(null);
  }, []);

  const value = useMemo(() => ({ customer, loading: customer === undefined, verify, signOut, refresh, setCustomer }), [customer, verify, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
