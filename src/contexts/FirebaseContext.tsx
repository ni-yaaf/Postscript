import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type { CloudLetterDoc, PublicLetter } from '../types/letter';
import { cloudDocToPublicLetter } from '../utils/cloudLetters';

interface FirebaseContextValue {
  authReady: boolean;
  sessionChecking: boolean;
  sessionAuthorized: boolean;
  user: User | null;
  isAdmin: boolean;
  signingIn: boolean;
  cloudLetters: PublicLetter[];
  myCloudDrafts: PublicLetter[];
  cloudLoading: boolean;
  unlockWithPasscode: (passcode: string) => Promise<void>;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authorizedAnonUid, setAuthorizedAnonUid] = useState<string | null>(
    null
  );
  const [sessionChecking, setSessionChecking] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudLetters, setCloudLetters] = useState<PublicLetter[]>([]);
  const [myCloudDrafts, setMyCloudDrafts] = useState<PublicLetter[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setAuthorizedAnonUid(null);
        setSessionChecking(false);
        setCloudLetters([]);
        setMyCloudDrafts([]);
        setCloudLoading(false);
      } else if (nextUser.emailVerified) {
        setSessionChecking(false);
      } else if (nextUser.isAnonymous) {
        setSessionChecking(true);
      } else {
        setSessionChecking(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);
  const isAnonymous = Boolean(user?.isAnonymous);

  useEffect(() => {
    if (!authReady) return;
    if (!uid || emailVerified || !isAnonymous) {
      setSessionChecking(false);
      return;
    }
    if (authorizedAnonUid === uid) {
      setSessionChecking(false);
      return;
    }

    let cancelled = false;
    setSessionChecking(true);
    getDoc(doc(db, 'sessions', uid))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          setAuthorizedAnonUid(uid);
        }
      })
      .catch(() => {
        // Leave authorizedAnonUid unset so PasswordGate can re-establish the session
      })
      .finally(() => {
        if (!cancelled) {
          setSessionChecking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, emailVerified, isAnonymous, authorizedAnonUid]);

  const sessionAuthorized = Boolean(
    uid && (emailVerified || (isAnonymous && authorizedAnonUid === uid))
  );

  useEffect(() => {
    if (!authReady || !uid || !sessionAuthorized) {
      setCloudLetters([]);
      setMyCloudDrafts([]);
      setCloudLoading(false);
      return;
    }

    setCloudLoading(true);
    const path = 'letters';
    const liveQuery = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(100)
    );

    const draftsQuery = query(
      collection(db, path),
      where('authorUid', '==', uid),
      limit(50)
    );

    const unsubLive = onSnapshot(
      liveQuery,
      (snapshot) => {
        const items: PublicLetter[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as CloudLetterDoc;
          items.push(cloudDocToPublicLetter(data));
        });
        items.sort(
          (a, b) =>
            new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
        );
        setCloudLetters(items);
        setCloudLoading(false);
      },
      (error) => {
        setCloudLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (err) {
          setFatalError(
            err instanceof Error ? err : new Error(String(err))
          );
        }
      }
    );

    const unsubDrafts = onSnapshot(
      draftsQuery,
      (snapshot) => {
        const drafts: PublicLetter[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as CloudLetterDoc;
          if (data.status !== 'published') {
            drafts.push(cloudDocToPublicLetter(data));
          }
        });
        drafts.sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
        setMyCloudDrafts(drafts);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (err) {
          setFatalError(
            err instanceof Error ? err : new Error(String(err))
          );
        }
      }
    );

    return () => {
      unsubLive();
      unsubDrafts();
    };
  }, [authReady, uid, sessionAuthorized]);

  const unlockWithPasscode = useCallback(
    async (passcode: string): Promise<void> => {
      let activeUser = auth.currentUser;
      if (!activeUser) {
        try {
          const cred = await signInAnonymously(auth);
          activeUser = cred.user;
        } catch (err) {
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code?: unknown }).code)
              : '';
          if (
            code === 'auth/operation-not-allowed' ||
            code === 'auth/admin-restricted-operation'
          ) {
            throw new Error(
              'Anonymous sign-in is not enabled in Firebase Console yet. Enable it under Authentication → Sign-in method → Anonymous.'
            );
          }
          if (code === 'auth/network-request-failed') {
            throw new Error(
              'Could not connect to sign-in. If you use Brave or an ad-blocker, turn off Shields for this site and try again.'
            );
          }
          throw err;
        }
      }

      if (activeUser.emailVerified) {
        return;
      }

      const sessionRef = doc(db, 'sessions', activeUser.uid);
      try {
        const existingSnap = await getDoc(sessionRef);
        if (!existingSnap.exists()) {
          await setDoc(sessionRef, {
            uid: activeUser.uid,
            passcode,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (
          msg.includes('offline') ||
          msg.includes('unavailable') ||
          msg.includes('network')
        ) {
          throw new Error(
            'Could not reach the letter database. If you use Brave or an ad-blocker, turn off Shields for this site and try again.'
          );
        }
        throw err;
      }
      setAuthorizedAnonUid(activeUser.uid);
      setSessionChecking(false);
    },
    []
  );

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    await firebaseSignOut(auth);
    setAuthorizedAnonUid(null);
  }, []);

  const isAdmin = Boolean(
    user?.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL
  );

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        sessionChecking,
        sessionAuthorized,
        user,
        isAdmin,
        signingIn,
        cloudLetters,
        myCloudDrafts,
        cloudLoading,
        unlockWithPasscode,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
