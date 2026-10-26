/** Scene windows in seconds: [start, end). Neighbouring scenes overlap slightly for a soft hand-off. Shared by the composition and the soundtrack. */
export const NPN_TIMELINE = { hook: [0, 1.9], look: [1.7, 4.2], explain: [4.0, 10.0], label: [9.8, 13.6], outro: [13.4, 16.0] } as const;
export const NPN_DURATION_SECONDS = 16;
