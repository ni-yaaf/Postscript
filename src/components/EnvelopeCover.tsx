import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { PostmarkStamp, WaxSealMark } from './Ornament';
import { formatReadableDate } from '../utils/text';

interface EnvelopeCoverProps {
  recipientLabel: string;
  authorLabel?: string;
  tone?: 'unc' | 'neonate';
  title: string;
  publishedAt: string;
  redditPostTitle?: string;
  onOpen: () => void;
}

export const EnvelopeCover: React.FC<EnvelopeCoverProps> = ({
  recipientLabel,
  authorLabel,
  tone = 'unc',
  title,
  publishedAt,
  redditPostTitle,
  onOpen,
}) => {
  const [isOpening, setIsOpening] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleBreakSeal = () => {
    if (isOpening) return;
    setIsOpening(true);
    timerRef.current = window.setTimeout(() => {
      onOpen();
    }, 240);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:py-20">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={
          isOpening
            ? { opacity: 0.92, y: -6, scale: 1.01 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="envelope-card group relative overflow-hidden rounded-xl px-7 py-10 sm:px-12 sm:py-14"
      >
        {/* Subtle envelope flap fold that lifts slightly on hover and opens when seal is broken */}
        <motion.div
          animate={
            isOpening
              ? { rotateX: -155, opacity: 0.25 }
              : { rotateX: 0, opacity: 1 }
          }
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="envelope-flap pointer-events-none absolute inset-x-0 top-0 h-20 origin-top"
          aria-hidden="true"
        />

        {/* Top Row: Postmark & Botanical Stamp */}
        <div className="relative flex items-start justify-between gap-4">
          <span className="font-handwritten text-xl text-[var(--ps-sheet-muted)]">
            {formatReadableDate(publishedAt)}
          </span>
          <PostmarkStamp dateText={publishedAt} tone={tone} />
        </div>

        {/* Addressed Envelope Center */}
        <div className="relative my-10 text-center sm:my-12">
          <p className="font-handwritten text-2xl text-[var(--ps-sheet-ink-2)]">
            For {recipientLabel},
          </p>
          <h1 className="mt-2 font-serif-editorial text-3xl font-medium leading-snug text-[var(--ps-sheet-ink)] sm:text-4xl [text-wrap:balance]">
            {title}
          </h1>
          {authorLabel && (
            <p
              className={`mt-2 font-handwritten text-xl ${
                tone === 'neonate'
                  ? 'text-[var(--ps-sheet-olive)]'
                  : 'text-[var(--ps-sheet-accent)]'
              }`}
            >
              From {authorLabel}
            </p>
          )}
          {redditPostTitle && (
            <p className="mx-auto mt-3 max-w-md text-xs italic text-[var(--ps-sheet-muted)]">
              In reply to: {redditPostTitle}
            </p>
          )}
        </div>

        {/* Interactive Wax Seal Opening Button */}
        <div className="relative flex flex-col items-center gap-3 pt-2">
          <motion.button
            type="button"
            onClick={handleBreakSeal}
            disabled={isOpening}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            className="group/btn inline-flex min-h-[48px] items-center gap-3 rounded-lg border border-[var(--ps-seal)]/45 bg-[var(--ps-seal)]/10 px-6 py-2.5 text-sm font-medium text-[var(--ps-seal)] transition-colors hover:border-[var(--ps-seal)] hover:bg-[var(--ps-seal)] hover:text-[#FAF4E9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ps-seal)] disabled:opacity-90"
          >
            <WaxSealMark className="h-6 w-6 transition-transform duration-200 group-hover/btn:rotate-12 group-hover/btn:scale-105" />
            <span>{isOpening ? 'Opening…' : 'Open letter'}</span>
          </motion.button>
          <span className="font-handwritten text-base text-[var(--ps-sheet-muted)]">
            A page kept just for you
          </span>
        </div>
      </motion.div>
    </div>
  );
};
