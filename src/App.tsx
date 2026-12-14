import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { PasswordGate } from './components/PasswordGate';
import { ReadingRoomLayout } from './components/ReadingRoomLayout';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { useFirebase } from './contexts/FirebaseContext';
import { useRouter } from './hooks/useRouter';
import { ComposeLetterPage } from './pages/ComposeLetterPage';
import { PublicLetterPage } from './pages/PublicLetterPage';
import { ReadingRoomIndexPage } from './pages/ReadingRoomIndexPage';
import { SettingsPage } from './pages/SettingsPage';
import type { AppSettings } from './types/letter';
import { loadSettings, saveSettings } from './utils/storage';

const GATE_STORAGE_KEY = 'postscript_gate_unlocked_v2';

export default function App() {
  const { route, navigate } = useRouter();
  const {
    authReady,
    sessionChecking,
    sessionAuthorized,
    cloudLetters,
    myCloudDrafts,
    cloudLoading,
  } = useFirebase();

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(GATE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (sessionAuthorized && !unlocked) {
      try {
        sessionStorage.setItem(GATE_STORAGE_KEY, '1');
      } catch {
        // Ignore sessionStorage restrictions
      }
      setUnlocked(true);
    }
  }, [sessionAuthorized, unlocked]);

  const addToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'neutral') => {
      const id = `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    root.dataset.paper = settings.paperStyle || 'cream';
  }, [settings.theme, settings.paperStyle]);

  const handleUpdateSettings = useCallback(
    (next: AppSettings) => {
      setSettings(next);
      const err = saveSettings(next);
      if (err) addToast(err, 'error');
    },
    [addToast]
  );

  const handleTogglePaperStyle = useCallback(() => {
    const nextPaper: AppSettings['paperStyle'] =
      settings.paperStyle === 'dark' ? 'cream' : 'dark';
    const next: AppSettings = { ...settings, paperStyle: nextPaper };
    handleUpdateSettings(next);
    addToast(
      nextPaper === 'dark'
        ? 'Switched to candlelight paper.'
        : 'Switched to warm cream paper.',
      'neutral'
    );
  }, [settings, handleUpdateSettings, addToast]);

  const needsPasswordGate =
    !unlocked || (authReady && !sessionChecking && !sessionAuthorized);

  const renderPage = () => {
    if (needsPasswordGate) {
      return (
        <PasswordGate
          onUnlock={() => {
            try {
              sessionStorage.setItem(GATE_STORAGE_KEY, '1');
            } catch {
              // Ignore sessionStorage restrictions
            }
            setUnlocked(true);
          }}
        />
      );
    }

    if (route.name === 'compose' || route.name === 'compose-edit') {
      const existingCloudLetter =
        route.name === 'compose-edit'
          ? cloudLetters.find((l) => l.id === route.cloudId) ||
            myCloudDrafts.find((l) => l.id === route.cloudId)
          : undefined;

      return (
        <ReadingRoomLayout
          showBackToCollection={true}
          hideComposeButton={true}
          paperStyle={settings.paperStyle}
          onTogglePaperStyle={handleTogglePaperStyle}
          onNavigate={navigate}
          onToast={addToast}
        >
          <motion.div
            key={route.name === 'compose-edit' ? `edit-${route.cloudId}` : 'compose'}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {route.name === 'compose-edit' && !existingCloudLetter ? (
              <div className="mx-auto max-w-xl px-5 py-20 text-center">
                <p className="font-serif-editorial text-2xl text-[var(--ps-text)]">
                  {cloudLoading
                    ? 'Opening your letter…'
                    : 'We could not find that letter to edit.'}
                </p>
                {!cloudLoading && (
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'reading-room' })}
                    className="mt-5 rounded-lg border border-[var(--ps-border)] px-4 py-2 text-sm font-medium text-[var(--ps-text)] hover:bg-[var(--ps-surface)]"
                  >
                    Back to Reading Room
                  </button>
                )}
              </div>
            ) : (
              <ComposeLetterPage
                settings={settings}
                replyToTitle={
                  route.name === 'compose' ? route.replyToTitle : undefined
                }
                replyToSlug={
                  route.name === 'compose' ? route.replyToSlug : undefined
                }
                existingCloudLetter={existingCloudLetter}
                onNavigate={navigate}
                onToast={addToast}
              />
            )}
          </motion.div>
        </ReadingRoomLayout>
      );
    }

    if (route.name === 'public-letter') {
      const resolvedLetter = cloudLetters.find((l) => l.slug === route.slug);

      return (
        <ReadingRoomLayout
          showBackToCollection={true}
          paperStyle={settings.paperStyle}
          onTogglePaperStyle={handleTogglePaperStyle}
          onNavigate={navigate}
          onToast={addToast}
        >
          <PublicLetterPage
            key={resolvedLetter?.slug || route.slug}
            letter={resolvedLetter}
            allLetters={cloudLetters}
            settings={settings}
            onTogglePaperStyle={handleTogglePaperStyle}
            onNavigate={navigate}
            onToast={addToast}
          />
        </ReadingRoomLayout>
      );
    }

    if (route.name === 'settings') {
      return (
        <ReadingRoomLayout
          showBackToCollection={true}
          paperStyle={settings.paperStyle}
          onTogglePaperStyle={handleTogglePaperStyle}
          onNavigate={navigate}
          onToast={addToast}
        >
          <motion.div
            key="settings"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <SettingsPage
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onNavigate={navigate}
              onToast={addToast}
            />
          </motion.div>
        </ReadingRoomLayout>
      );
    }

    return (
      <ReadingRoomLayout
        showBackToCollection={false}
        paperStyle={settings.paperStyle}
        onTogglePaperStyle={handleTogglePaperStyle}
        onNavigate={navigate}
        onToast={addToast}
      >
        <motion.div
          key="reading-room"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          <ReadingRoomIndexPage
            recipientLabel={settings.recipientLabel}
            onNavigate={navigate}
            onToast={addToast}
          />
        </motion.div>
      </ReadingRoomLayout>
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      {renderPage()}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MotionConfig>
  );
}
