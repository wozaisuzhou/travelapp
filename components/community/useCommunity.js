'use client';

import { COMMUNITY } from '../../lib/features';
import { useCallback, useEffect, useState } from 'react';

const ERRORS = ['bad_video', 'signed_out', 'missing', 'name_taken', 'need_nickname', 'adult', 'too_many', 'too_many_posts', 'gone', 'full', 'closed', 'bad_deadline', 'too_few'];

export async function send(body) {
  const res = await fetch('/api/community', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    throw new Error(ERRORS.includes(error) ? error : 'requestFailed');
  }
}

// 读取社区数据；act 提交一个操作后重新读取。url 或登录状态变化时自动刷新
export function useCommunity(url, user) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!COMMUNITY) return;
    let stale = false;
    fetch(url, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(
        (json) => !stale && setData(json),
        () => !stale && setError('requestFailed'),
      );
    return () => {
      stale = true;
    };
  }, [url, user, version]);

  useEffect(() => setData(null), [url]);

  const act = useCallback(async (body) => {
    setError('');
    try {
      await send(body);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setVersion((n) => n + 1);
    }
  }, []);

  return { data, error, act };
}
