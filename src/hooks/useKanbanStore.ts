import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  applyCardTransition,
  buildAtomicSwap,
  buildSplitCards,
  canPlaceCardInColumn,
  computeWeeklyFlush,
  createStarterCards,
  generateSafeId,
  MoveCheckResult,
  sanitizeBoardSettings,
  sanitizeCardInput,
} from '../lib/kanbanRules';
import {
  BoardSettings,
  CardDraftInput,
  ColumnId,
  DEFAULT_BOARD_SETTINGS,
  KanbanCard,
  LaneId,
  WeeklyFlushRecord,
} from '../types/kanban';

const LOCAL_CARDS_KEY = 'pull_and_flow_cards_v1';
const LOCAL_SETTINGS_KEY = 'pull_and_flow_settings_v1';
const LOCAL_FLUSHES_KEY = 'pull_and_flow_flushes_v1';
const LOCAL_OWNER_ID = 'local_guest';

function toMillis(value: unknown, fallback: number): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

function loadLocalCards(): KanbanCard[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_CARDS_KEY);
    if (!raw) {
      const seeded = createStarterCards(LOCAL_OWNER_ID);
      window.localStorage.setItem(LOCAL_CARDS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : createStarterCards(LOCAL_OWNER_ID);
  } catch {
    return createStarterCards(LOCAL_OWNER_ID);
  }
}

function loadLocalSettings(): BoardSettings {
  try {
    const raw = window.localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_BOARD_SETTINGS;
    return sanitizeBoardSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_BOARD_SETTINGS;
  }
}

function loadLocalFlushes(): WeeklyFlushRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_FLUSHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export interface WipGuardPrompt {
  card: KanbanCard;
  targetLane: LaneId;
  targetColumn: ColumnId;
  check: MoveCheckResult;
}

export function useKanbanStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [cards, setCards] = useState<KanbanCard[]>(() => loadLocalCards());
  const [settings, setSettings] = useState<BoardSettings>(() => loadLocalSettings());
  const [flushes, setFlushes] = useState<WeeklyFlushRecord[]>(() => loadLocalFlushes());
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [wipGuard, setWipGuard] = useState<WipGuardPrompt | null>(null);

  const settingsExistsInCloudRef = useRef(false);

  // Persist local mode state to localStorage
  const saveLocalCards = useCallback((next: KanbanCard[]) => {
    setCards(next);
    try {
      window.localStorage.setItem(LOCAL_CARDS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }, []);

  const saveLocalSettings = useCallback((next: BoardSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const saveLocalFlushes = useCallback((next: WeeklyFlushRecord[]) => {
    setFlushes(next);
    try {
      window.localStorage.setItem(LOCAL_FLUSHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  // Multi-tab sync when using local mode
  useEffect(() => {
    if (user) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LOCAL_CARDS_KEY) setCards(loadLocalCards());
      if (event.key === LOCAL_SETTINGS_KEY) setSettings(loadLocalSettings());
      if (event.key === LOCAL_FLUSHES_KEY) setFlushes(loadLocalFlushes());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [user]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setCloudError(null);
      if (!nextUser) {
        settingsExistsInCloudRef.current = false;
        setCards(loadLocalCards());
        setSettings(loadLocalSettings());
        setFlushes(loadLocalFlushes());
        setCloudLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Real-time Firestore onSnapshot listeners when authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    setCloudLoading(true);
    setCloudError(null);

    const cardsPath = `users/${user.uid}/cards`;
    const settingsPath = `users/${user.uid}/settings/board`;
    const flushesPath = `users/${user.uid}/flushes`;

    const cardsQuery = query(collection(db, cardsPath), where('ownerId', '==', user.uid));
    const unsubCards = onSnapshot(
      cardsQuery,
      (snapshot) => {
        const nextCards: KanbanCard[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const now = Date.now();
          return {
            id: docSnap.id,
            ownerId: String(data.ownerId ?? user.uid),
            title: String(data.title ?? ''),
            notes: String(data.notes ?? ''),
            lane: data.lane === 'life_admin' ? 'life_admin' : 'deep_work',
            column: ['backlog', 'ready', 'doing', 'done', 'waiting'].includes(data.column)
              ? data.column
              : 'backlog',
            estimateMinutes: typeof data.estimateMinutes === 'number' ? data.estimateMinutes : 45,
            energy: data.energy === 'low_energy' ? 'low_energy' : 'high_focus',
            waitingOn: String(data.waitingOn ?? ''),
            order: typeof data.order === 'number' ? data.order : 0,
            enteredDoingAt: typeof data.enteredDoingAt === 'number' ? data.enteredDoingAt : 0,
            completedAt: typeof data.completedAt === 'number' ? data.completedAt : 0,
            createdAtMs: toMillis(data.createdAt, now),
            updatedAtMs: toMillis(data.updatedAt, now),
          };
        });
        nextCards.sort((a, b) => a.order - b.order || a.createdAtMs - b.createdAtMs);
        setCards(nextCards);
        setCloudLoading(false);
      },
      (error) => {
        setCloudLoading(false);
        setCloudError('Could not sync cards from Firestore.');
        try {
          handleFirestoreError(error, OperationType.LIST, cardsPath);
        } catch {
          // logged with full FirestoreErrorInfo
        }
      },
    );

    const unsubSettings = onSnapshot(
      doc(db, settingsPath),
      (docSnap) => {
        if (docSnap.exists()) {
          settingsExistsInCloudRef.current = true;
          const data = docSnap.data();
          setSettings(
            sanitizeBoardSettings({
              deepWorkWipCap: Number(data.deepWorkWipCap ?? 1),
              lifeAdminWipCap: Number(data.lifeAdminWipCap ?? 1),
              readyCap: Number(data.readyCap ?? 5),
              showLifeLane:
                typeof data.showLifeLane === 'boolean' ? data.showLifeLane : true,
              showWaitingTray:
                typeof data.showWaitingTray === 'boolean' ? data.showWaitingTray : true,
            }),
          );
        } else {
          settingsExistsInCloudRef.current = false;
          setSettings(DEFAULT_BOARD_SETTINGS);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, settingsPath);
        } catch {
          // logged
        }
      },
    );

    const flushesQuery = query(collection(db, flushesPath), where('ownerId', '==', user.uid));
    const unsubFlushes = onSnapshot(
      flushesQuery,
      (snapshot) => {
        const nextFlushes: WeeklyFlushRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(data.ownerId ?? user.uid),
            weekLabel: String(data.weekLabel ?? ''),
            deepWorkCount: Number(data.deepWorkCount ?? 0),
            lifeAdminCount: Number(data.lifeAdminCount ?? 0),
            totalCount: Number(data.totalCount ?? 0),
            completedTitles: Array.isArray(data.completedTitles)
              ? data.completedTitles.map(String)
              : [],
            createdAtMs: toMillis(data.createdAt, Date.now()),
          };
        });
        nextFlushes.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFlushes(nextFlushes);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, flushesPath);
        } catch {
          // logged
        }
      },
    );

    return () => {
      unsubCards();
      unsubSettings();
      unsubFlushes();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const createCard = useCallback(
    async (draft: CardDraftInput): Promise<{ ok: boolean; error?: string }> => {
      const validation = sanitizeCardInput(draft);
      if (!validation.valid || !validation.sanitized) {
        return { ok: false, error: validation.error };
      }

      const data = validation.sanitized;
      const capCheck = canPlaceCardInColumn(cards, data.lane, data.column, settings);
      if (!capCheck.allowed) {
        return { ok: false, error: capCheck.message };
      }

      const now = Date.now();
      const cardId = generateSafeId('card');
      const nextOrder =
        cards
          .filter((c) => c.lane === data.lane && c.column === data.column)
          .reduce((max, c) => Math.max(max, c.order), 0) + 100;

      const enteredDoingAt = data.column === 'doing' ? now : 0;
      const completedAt = data.column === 'done' ? now : 0;

      if (!user) {
        const newCard: KanbanCard = {
          id: cardId,
          ownerId: LOCAL_OWNER_ID,
          ...data,
          order: nextOrder,
          enteredDoingAt,
          completedAt,
          createdAtMs: now,
          updatedAtMs: now,
        };
        saveLocalCards([...cards, newCard]);
        return { ok: true };
      }

      const path = `users/${user.uid}/cards/${cardId}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: user.uid,
          title: data.title,
          notes: data.notes,
          lane: data.lane,
          column: data.column,
          estimateMinutes: data.estimateMinutes,
          energy: data.energy,
          waitingOn: data.waitingOn,
          order: nextOrder,
          enteredDoingAt,
          completedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, path);
        } catch {
          // logged
        }
        return { ok: false, error: 'Could not save card to cloud sync.' };
      }
    },
    [cards, saveLocalCards, settings, user],
  );

  const updateCardDetails = useCallback(
    async (
      cardId: string,
      draft: CardDraftInput,
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = cards.find((c) => c.id === cardId);
      if (!existing) return { ok: false, error: 'Card not found.' };

      const validation = sanitizeCardInput(draft);
      if (!validation.valid || !validation.sanitized) {
        return { ok: false, error: validation.error };
      }
      const data = validation.sanitized;

      // If column or lane changed, enforce WIP / Ready caps
      if (data.column !== existing.column || data.lane !== existing.lane) {
        const capCheck = canPlaceCardInColumn(cards, data.lane, data.column, settings, cardId);
        if (!capCheck.allowed) {
          return { ok: false, error: capCheck.message };
        }
      }

      const now = Date.now();
      const transitioned = applyCardTransition(
        {
          ...existing,
          title: data.title,
          notes: data.notes,
          estimateMinutes: data.estimateMinutes,
          energy: data.energy,
        },
        data.column,
        data.lane,
        { waitingOn: data.waitingOn, nowMs: now },
      );

      if (!user) {
        saveLocalCards(cards.map((c) => (c.id === cardId ? transitioned : c)));
        return { ok: true };
      }

      const path = `users/${user.uid}/cards/${cardId}`;
      try {
        // Respect Action 1 (details) vs Action 2 (transition) allowlists in firestore.rules
        const columnChanged =
          data.column !== existing.column ||
          transitioned.enteredDoingAt !== existing.enteredDoingAt ||
          transitioned.completedAt !== existing.completedAt;

        await updateDoc(doc(db, path), {
          title: transitioned.title,
          notes: transitioned.notes,
          lane: transitioned.lane,
          estimateMinutes: transitioned.estimateMinutes,
          energy: transitioned.energy,
          waitingOn: transitioned.waitingOn,
          updatedAt: serverTimestamp(),
        });

        if (columnChanged) {
          await updateDoc(doc(db, path), {
            column: transitioned.column,
            lane: transitioned.lane,
            order: transitioned.order,
            enteredDoingAt: transitioned.enteredDoingAt,
            completedAt: transitioned.completedAt,
            waitingOn: transitioned.waitingOn,
            updatedAt: serverTimestamp(),
          });
        }

        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch {
          // logged
        }
        return { ok: false, error: 'Could not update card.' };
      }
    },
    [cards, saveLocalCards, settings, user],
  );

  const moveCard = useCallback(
    async (
      cardId: string,
      targetLane: LaneId,
      targetColumn: ColumnId,
      options?: { waitingOn?: string; bypassPrompt?: boolean },
    ): Promise<boolean> => {
      const card = cards.find((c) => c.id === cardId);
      if (!card) return false;
      if (
        card.lane === targetLane &&
        card.column === targetColumn &&
        options?.waitingOn === undefined
      ) {
        return true;
      }

      const capCheck = canPlaceCardInColumn(cards, targetLane, targetColumn, settings, cardId);
      if (!capCheck.allowed) {
        if (!options?.bypassPrompt) {
          setWipGuard({ card, targetLane, targetColumn, check: capCheck });
        }
        return false;
      }

      setWipGuard(null);
      const now = Date.now();
      const nextOrder =
        cards
          .filter((c) => c.lane === targetLane && c.column === targetColumn && c.id !== cardId)
          .reduce((max, c) => Math.max(max, c.order), 0) + 100;

      const updated = applyCardTransition(card, targetColumn, targetLane, {
        waitingOn: options?.waitingOn,
        nowMs: now,
        order: nextOrder,
      });

      if (!user) {
        saveLocalCards(cards.map((c) => (c.id === cardId ? updated : c)));
        return true;
      }

      const path = `users/${user.uid}/cards/${cardId}`;
      try {
        await updateDoc(doc(db, path), {
          column: updated.column,
          lane: updated.lane,
          order: updated.order,
          enteredDoingAt: updated.enteredDoingAt,
          completedAt: updated.completedAt,
          waitingOn: updated.waitingOn,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch {
          // logged
        }
        return false;
      }
    },
    [cards, saveLocalCards, settings, user],
  );

  const swapIntoDoing = useCallback(
    async (
      blockingCardId: string,
      blockingDestination: 'done' | 'ready',
      incomingCardId: string,
      targetLane: LaneId,
    ): Promise<boolean> => {
      const result = buildAtomicSwap(
        cards,
        blockingCardId,
        blockingDestination,
        incomingCardId,
        targetLane,
      );
      if (!result) return false;

      setWipGuard(null);

      if (!user) {
        saveLocalCards(result.nextCards);
        return true;
      }

      const blockerPath = `users/${user.uid}/cards/${result.updatedBlocker.id}`;
      const incomingPath = `users/${user.uid}/cards/${result.updatedIncoming.id}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, blockerPath), {
          column: result.updatedBlocker.column,
          lane: result.updatedBlocker.lane,
          order: result.updatedBlocker.order,
          enteredDoingAt: result.updatedBlocker.enteredDoingAt,
          completedAt: result.updatedBlocker.completedAt,
          waitingOn: result.updatedBlocker.waitingOn,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, incomingPath), {
          column: result.updatedIncoming.column,
          lane: result.updatedIncoming.lane,
          order: result.updatedIncoming.order,
          enteredDoingAt: result.updatedIncoming.enteredDoingAt,
          completedAt: result.updatedIncoming.completedAt,
          waitingOn: result.updatedIncoming.waitingOn,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, incomingPath);
        } catch {
          // logged
        }
        return false;
      }
    },
    [cards, saveLocalCards, user],
  );

  const toggleCardEnergy = useCallback(
    async (cardId: string): Promise<void> => {
      const existing = cards.find((c) => c.id === cardId);
      if (!existing) return;
      const nextEnergy = existing.energy === 'high_focus' ? 'low_energy' : 'high_focus';
      const now = Date.now();

      if (!user) {
        saveLocalCards(
          cards.map((c) =>
            c.id === cardId ? { ...c, energy: nextEnergy, updatedAtMs: now } : c,
          ),
        );
        return;
      }

      const path = `users/${user.uid}/cards/${cardId}`;
      try {
        await updateDoc(doc(db, path), {
          energy: nextEnergy,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch {
          // logged
        }
      }
    },
    [cards, saveLocalCards, user],
  );

  const deleteCard = useCallback(
    async (cardId: string): Promise<void> => {
      if (!user) {
        saveLocalCards(cards.filter((c) => c.id !== cardId));
        return;
      }

      const path = `users/${user.uid}/cards/${cardId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, path);
        } catch {
          // logged
        }
      }
    },
    [cards, saveLocalCards, user],
  );

  const splitCard = useCallback(
    async (
      cardId: string,
      firstTitle: string,
      secondTitle: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const original = cards.find((c) => c.id === cardId);
      if (!original) return { ok: false, error: 'Card not found.' };

      const secondId = generateSafeId('card');
      const result = buildSplitCards(original, firstTitle, secondTitle, cards, settings, secondId);
      if ('error' in result) {
        return { ok: false, error: result.error };
      }

      const { updatedFirst, createdSecond } = result;

      if (!user) {
        saveLocalCards([
          ...cards.map((c) => (c.id === cardId ? updatedFirst : c)),
          createdSecond,
        ]);
        return { ok: true };
      }

      const firstPath = `users/${user.uid}/cards/${cardId}`;
      const secondPath = `users/${user.uid}/cards/${secondId}`;
      try {
        await updateDoc(doc(db, firstPath), {
          title: updatedFirst.title,
          notes: updatedFirst.notes,
          lane: updatedFirst.lane,
          estimateMinutes: updatedFirst.estimateMinutes,
          energy: updatedFirst.energy,
          waitingOn: updatedFirst.waitingOn,
          updatedAt: serverTimestamp(),
        });
        if (updatedFirst.enteredDoingAt !== original.enteredDoingAt) {
          await updateDoc(doc(db, firstPath), {
            column: updatedFirst.column,
            lane: updatedFirst.lane,
            order: updatedFirst.order,
            enteredDoingAt: updatedFirst.enteredDoingAt,
            completedAt: updatedFirst.completedAt,
            waitingOn: updatedFirst.waitingOn,
            updatedAt: serverTimestamp(),
          });
        }
        await setDoc(doc(db, secondPath), {
          ownerId: user.uid,
          title: createdSecond.title,
          notes: createdSecond.notes,
          lane: createdSecond.lane,
          column: createdSecond.column,
          estimateMinutes: createdSecond.estimateMinutes,
          energy: createdSecond.energy,
          waitingOn: createdSecond.waitingOn,
          order: createdSecond.order,
          enteredDoingAt: createdSecond.enteredDoingAt,
          completedAt: createdSecond.completedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, secondPath);
        } catch {
          // logged
        }
        return { ok: false, error: 'Could not split card in cloud sync.' };
      }
    },
    [cards, saveLocalCards, settings, user],
  );

  const flushDoneCards = useCallback(async (): Promise<{ ok: boolean; flushedCount: number }> => {
    const flushId = generateSafeId('flush');
    const ownerId = user ? user.uid : LOCAL_OWNER_ID;
    const { flushRecord, doneCardIds, remainingCards } = computeWeeklyFlush(
      cards,
      ownerId,
      flushId,
    );

    if (!flushRecord || doneCardIds.length === 0) {
      return { ok: false, flushedCount: 0 };
    }

    if (!user) {
      saveLocalCards(remainingCards);
      saveLocalFlushes([flushRecord, ...flushes]);
      return { ok: true, flushedCount: doneCardIds.length };
    }

    const flushPath = `users/${user.uid}/flushes/${flushId}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, flushPath), {
        ownerId: user.uid,
        weekLabel: flushRecord.weekLabel,
        deepWorkCount: flushRecord.deepWorkCount,
        lifeAdminCount: flushRecord.lifeAdminCount,
        totalCount: flushRecord.totalCount,
        completedTitles: flushRecord.completedTitles,
        createdAt: serverTimestamp(),
      });
      for (const id of doneCardIds) {
        batch.delete(doc(db, `users/${user.uid}/cards/${id}`));
      }
      await batch.commit();
      return { ok: true, flushedCount: doneCardIds.length };
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, flushPath);
      } catch {
        // logged
      }
      return { ok: false, flushedCount: 0 };
    }
  }, [cards, flushes, saveLocalCards, saveLocalFlushes, user]);

  const updateSettings = useCallback(
    async (next: BoardSettings): Promise<void> => {
      const clean = sanitizeBoardSettings(next);
      if (!user) {
        saveLocalSettings(clean);
        return;
      }

      // Optimistically update local React state so toggling visibility feels instant
      setSettings(clean);

      const path = `users/${user.uid}/settings/board`;
      const updatePayload = {
        deepWorkWipCap: clean.deepWorkWipCap,
        lifeAdminWipCap: clean.lifeAdminWipCap,
        readyCap: clean.readyCap,
        showLifeLane: clean.showLifeLane,
        showWaitingTray: clean.showWaitingTray,
        updatedAt: serverTimestamp(),
      };

      try {
        if (settingsExistsInCloudRef.current) {
          await updateDoc(doc(db, path), updatePayload);
        } else {
          settingsExistsInCloudRef.current = true;
          try {
            await setDoc(doc(db, path), {
              ownerId: user.uid,
              ...updatePayload,
              createdAt: serverTimestamp(),
            });
          } catch {
            // If another tab or rapid click created the settings doc first, fall back to updateDoc
            await updateDoc(doc(db, path), updatePayload);
          }
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, path);
        } catch {
          // logged
        }
      }
    },
    [saveLocalSettings, user],
  );

  const importLocalOrStarterToCloud = useCallback(async () => {
    if (!user) return;
    const localCards = loadLocalCards();
    const source = localCards.length > 0 ? localCards : createStarterCards(user.uid);
    const batch = writeBatch(db);

    for (const item of source) {
      const cardId = generateSafeId('card');
      batch.set(doc(db, `users/${user.uid}/cards/${cardId}`), {
        ownerId: user.uid,
        title: item.title.slice(0, 160),
        notes: item.notes.slice(0, 1000),
        lane: item.lane,
        column: item.column,
        estimateMinutes: item.estimateMinutes,
        energy: item.energy,
        waitingOn: item.waitingOn.slice(0, 200),
        order: item.order,
        enteredDoingAt: item.enteredDoingAt,
        completedAt: item.completedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/cards`);
      } catch {
        // logged
      }
    }
  }, [user]);

  const dismissWipGuard = useCallback(() => setWipGuard(null), []);

  return {
    user,
    authReady,
    authBusy,
    authError,
    cloudLoading,
    cloudError,
    cards,
    settings,
    flushes,
    wipGuard,
    dismissWipGuard,
    signInWithGoogle,
    signOutUser,
    createCard,
    updateCardDetails,
    moveCard,
    swapIntoDoing,
    toggleCardEnergy,
    deleteCard,
    splitCard,
    flushDoneCards,
    updateSettings,
    importLocalOrStarterToCloud,
  };
}
