export const EASE_CINEMA = [0.15, 0.7, 0.2, 1];
export const EASE_SETTLE = [0.22, 1, 0.36, 1];

export const routeLetterboxVariants = {
  initial: { opacity: 0, clipPath: 'inset(6% 0% 6% 0%)' },
  animate: {
    opacity: 1,
    clipPath: 'inset(0% 0% 0% 0%)',
    transition: { duration: 0.55, ease: EASE_CINEMA },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.22, ease: 'easeOut' },
  },
};

export const reducedRouteVariants = {
  initial: { opacity: 1 },
  animate: { opacity: 1, transition: { duration: 0 } },
  exit: { opacity: 1, transition: { duration: 0 } },
};

export const titleMaskVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.85, ease: EASE_CINEMA },
  },
};

export const editorialStagger = {
  hidden: { opacity: 0, y: 20 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.65, delay, ease: EASE_SETTLE },
  }),
};

export const cardStaggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.032,
      delayChildren: 0.05,
    },
  },
};

export const cardStaggerItem = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: EASE_SETTLE },
  },
};

export const modalBackdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.16, ease: 'easeOut' } },
  exit: { opacity: 0, transition: { duration: 0.14, ease: 'easeIn' } },
};

export const modalPanelVariants = {
  hidden: { opacity: 0, scale: 0.98, y: 8 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: EASE_SETTLE } },
  exit: { opacity: 0, scale: 0.98, y: 6, transition: { duration: 0.16, ease: 'easeIn' } },
};
