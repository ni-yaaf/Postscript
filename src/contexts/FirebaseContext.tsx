import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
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
  user: User | null;
  isAdmin: boolean;
  signingIn: boolean;
  cloudLetters: PublicLetter[];
  cloudLoading: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudLetters, setCloudLetters] = useState<PublicLetter[]>([]);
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
        setCloudLetters([]);
        setCloudLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setCloudLetters([]);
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

    const unsubscribe = onSnapshot(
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

    return unsubscribe;
  }, [authReady, uid, emailVerified]);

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
        user,
        isAdmin,
        signingIn,
        cloudLetters,
        cloudLoading,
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
