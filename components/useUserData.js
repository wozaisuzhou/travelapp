'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { cleanData, emptyData, mergeData, newTrip } from '../lib/userData';

const KEY = 'travel-user-v1';

const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

function load() {
  const saved = readJson(KEY);
  if (saved?.data) return { owner: saved.owner ?? null, dirty: !!saved.dirty, rev: 0, data: cleanData(saved.data) };
  // 旧版本只有一个行程和目标列表
  const oldTrip = readJson('travel-trip');
  const trip = { ...newTrip(), ...oldTrip };
  return { owner: null, dirty: false, rev: 0, data: cleanData({ goals: readJson('travel-goals'), trips: [trip], activeTripId: trip.id }) };
}

async function api(path, method = 'GET', body) {
  const res = await fetch(path, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? 'network'), { status: res.status });
  return json;
}

// 行程、目标、头像。游客只存在浏览器里；登录后同步到服务器
export function useUserData() {
  const [state, setState] = useState(load);
  const [user, setUser] = useState(null);
  const [sync, setSync] = useState('saved');
  const [storageFailed, setStorageFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ owner: state.owner, dirty: state.dirty, data: state.data }));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }, [state]);

  const update = useCallback(
    (change) => setState((s) => ({ ...s, dirty: true, rev: s.rev + 1, data: change(s.data) })),
    [],
  );

  // 登录后决定用哪份数据
  async function adopt(account) {
    const { data } = await api('/api/data');
    setState((s) => {
      const server = data && cleanData(data);
      let next;
      if (s.owner === null) next = { data: server ? mergeData(server, s.data) : s.data, dirty: true };
      else if (s.owner === account.id) next = s.dirty || !server ? { data: s.data, dirty: true } : { data: server, dirty: false };
      else next = { data: server ?? emptyData(), dirty: false }; // 本机是别人的数据，丢弃
      return { ...next, owner: account.id, rev: s.rev + 1 };
    });
    setUser(account);
  }

  useEffect(() => {
    api('/api/auth')
      .then(({ user: account }) => account && adopt(account))
      .catch(() => setSync('error'));
  }, []);

  const upload = (s) => api('/api/data', 'PUT', { userId: s.owner, data: s.data });

  useEffect(() => {
    if (!user || state.owner !== user.id || !state.dirty) return;
    setSync('saving');
    let retryTimer;
    const timer = setTimeout(async () => {
      try {
        await upload(state);
        setState((s) => (s.rev === state.rev ? { ...s, dirty: false } : s));
        setSync('saved');
      } catch (error) {
        if (error.status === 401) return setUser(null); // 登录过期，数据留在本机
        setSync('error');
        retryTimer = setTimeout(() => setRetry((n) => n + 1), 10000);
      }
    }, 800);
    return () => {
      clearTimeout(timer);
      clearTimeout(retryTimer);
    };
  }, [user, state, retry]);

  async function rename(nickname) {
    await api('/api/community', 'POST', { action: 'nickname', nickname });
    setUser((u) => ({ ...u, nickname: nickname.trim() }));
  }

  async function signIn(action, email, password, nickname) {
    const { user: account } = await api('/api/auth', 'POST', { action, email, password, nickname });
    await adopt(account);
  }

  // 退出后清掉本机数据，避免下一个使用这台电脑的人看到
  function forget() {
    setUser(null);
    setState((s) => ({ owner: null, dirty: false, rev: s.rev + 1, data: emptyData() }));
  }

  async function signOut() {
    if (latest.current.dirty) await upload(latest.current); // 没保存成功就不退出
    await api('/api/auth', 'POST', { action: 'logout' });
    forget();
  }

  async function deleteAccount(password) {
    await api('/api/auth', 'POST', { action: 'delete', password });
    forget();
  }

  // 忘记密码：发重置链接；从链接回来后设新密码并直接登录
  const requestReset = (email, lang) => api('/api/auth/reset', 'POST', { action: 'request', email, lang });
  async function resetPassword(token, password) {
    await api('/api/auth/reset', 'POST', { action: 'reset', token, password });
    await adopt((await api('/api/auth', 'GET')).user);
  }

  return { data: state.data, update, user, sync, storageFailed, signIn, signOut, deleteAccount, rename, requestReset, resetPassword };
}
