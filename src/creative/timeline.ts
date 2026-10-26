/** Scene windows in seconds: [start, end). Neighbouring scenes overlap slightly for a soft hand-off. Shared by the composition and the soundtrack. */
export const NPN_TIMELINE = { hook: [0, 1.9], look: [1.7, 6.2], explain: [6.0, 13.0], label: [12.8, 16.6], outro: [16.4, 19.0] } as const;
export const NPN_DURATION_SECONDS = 19;
