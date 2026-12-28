import { useEffect, useRef, useState } from 'react';

/**
 * State đồng bộ theo chủ sở hữu tài khoản, chặn lỗi ghi đè dữ liệu của tài khoản cũ
 * sang khóa lưu trữ của tài khoản mới trong cùng commit đổi phiên.
 */
export function useAccountScopedState<T>(
  ownerKey: string,
  load: () => T,
  save: (value: T) => void,
  canSave = true,
) {
  const [state, setState] = useState<T>(() => load());
  const [loadedOwner, setLoadedOwner] = useState(ownerKey);
  const loadRef = useRef(load);
  const saveRef = useRef(save);
  loadRef.current = load;
  saveRef.current = save;

  useEffect(() => {
    if (loadedOwner === ownerKey) return;
    setState(loadRef.current());
    setLoadedOwner(ownerKey);
  }, [ownerKey, loadedOwner]);

  useEffect(() => {
    if (!canSave || loadedOwner !== ownerKey) return;
    saveRef.current(state);
  }, [state, ownerKey, loadedOwner, canSave]);

  return [state, setState] as const;
}
