
// Generate a random game code
export const generateGameCode = (): string => {
  // Create a 6-character alphanumeric code
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
};

// Generate a unique player ID
export const generatePlayerId = (): string => {
  return 'player_' + Math.random().toString(36).substring(2, 9);
};

// Mock function to validate game code
export const isValidGameCode = (code: string): boolean => {
  // In a real app, this would check against active game sessions
  return code.length === 6;
};

// First-year engineering (FE) subjects
export const engineeringSubjects = [
  { id: "engineering-mathematics", name: "Engineering Mathematics" },
  { id: "engineering-physics", name: "Engineering Physics" },
  { id: "engineering-chemistry", name: "Engineering Chemistry" },
  { id: "basic-electrical-engineering", name: "Basic Electrical Engineering" },
  { id: "engineering-graphics", name: "Engineering Graphics (EGA)" },
  { id: "programming-problem-solving", name: "Programming & Problem Solving" },
  { id: "basic-electronics-engineering", name: "Basic Electronics Engineering" },
  { id: "engineering-mechanics", name: "Engineering Mechanics" },
  { id: "iks", name: "Indian Knowledge System (IKS)" },
  { id: "dtil", name: "Design Thinking & Innovation Lab (DTIL)" },
  { id: "fce", name: "Fundamental Computer Engineering (FCE)" },
  { id: "life-skills", name: "Life Skills" },
];

export const gameUtils = {
  gradeLevels: [
    'Division A', 'Division B', 'Division C', 'Division D', 'Division E',
    'Division F', 'Division G', 'Division H', 'Division I', 'Division J',
  ],
};

export const sampleQuizzes = [];
