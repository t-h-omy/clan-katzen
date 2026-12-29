import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SLOT_IDS } from '../../game/core/save.ts';
import type { SaveFile, SlotStore } from '../../game/persistence/slot-store.ts';
import type { SlotActions, SlotList } from '../../ui/ports.ts';
import { openDurableStore, openGuestStore } from './storage.ts';

type Storage = { mode: 'opening' | 'denied' } | { mode: 'durable' | 'guest'; store: SlotStore };

const MAX_FILE_BYTES = 5_000_000;

export function download({ name, bytes }: SaveFile): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers read the file only after the click has returned.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

export function useSlots() {
  const [storage, setStorage] = useState<Storage>({ mode: 'opening' });
  const [slots, setSlots] = useState<SlotList>({ kind: 'loading' });
  const [openings, setOpenings] = useState(0);
  const reads = useRef(0);
  const store = 'store' in storage ? storage.store : undefined;

  useEffect(() => {
    let active = true;
    void openDurableStore().then((opened) => {
      if (active) setStorage(opened ? { mode: 'durable', store: opened } : { mode: 'denied' });
    });
    return () => {
      active = false;
    };
  }, [openings]);

  /** The newest read wins. The old list stays visible meanwhile. */
  const refresh = useCallback(async () => {
    if (!store) return;
    reads.current += 1;
    const read = reads.current;
    let list: SlotList;
    try {
      const cards = await Promise.all(SLOT_IDS.map((slotId) => store.inspect(slotId)));
      list = { kind: 'ready', cards, last: await store.lastPlayable() };
    } catch {
      list = { kind: 'failed' };
    }
    if (read === reads.current) setSlots(list);
  }, [store]);

  const actions = useMemo((): SlotActions | undefined => {
    if (!store) return undefined;
    const settled = async (work: ReturnType<SlotStore['remove' | 'migrate']>) => {
      const result = await work;
      await refresh();
      return result.ok ? undefined : result.problem;
    };
    return {
      remove: ({ slotId, revision }) => settled(store.remove(slotId, revision)),
      migrate: ({ slotId, revision }) => settled(store.migrate(slotId, revision)),
      async importFile({ slotId, revision }, file, consent) {
        if (file.size > MAX_FILE_BYTES) return 'tooLarge';
        let bytes: Uint8Array<ArrayBuffer>;
        try {
          bytes = new Uint8Array(await file.arrayBuffer());
        } catch {
          return 'malformed';
        }
        return settled(store.importFile(slotId, revision, bytes, consent));
      },
      async exportSlot({ slotId }) {
        const result = await store.exportSlot(slotId);
        if (!result.ok) return result.problem;
        download(result.file);
        return undefined;
      },
    };
  }, [store, refresh]);

  return {
    mode: storage.mode,
    store,
    slots,
    actions,
    refresh,
    /** Only after the player chose it. */
    playAsGuest: () => {
      setStorage({ mode: 'guest', store: openGuestStore() });
    },
    retry: () => {
      if (store) void refresh();
      else {
        setStorage({ mode: 'opening' });
        setOpenings((count) => count + 1);
      }
    },
  };
}
