/**
 * VIP Admin Configuration
 * Roll number 051107 bypasses all class/name lookups and
 * gets special access to join any quiz with a VIP entry animation.
 * 
 * When admin joins a game, we write a Firebase signal so EVERY
 * connected screen (host + all players) fires the full-screen animation.
 */

import { getDatabase, ref, get, set, onValue, off } from 'firebase/database';
import { app } from '@/lib/firebaseConfig';

export const VIP_ADMIN_ROLL = '051107';
export const VIP_ADMIN_CLASS = 'VIP';
export const VIP_ADMIN_NAME = 'MR SURAJ ZALKE';

/** The full VIP player record stored in Firebase */
export const VIP_PLAYER_RECORD = {
  name: VIP_ADMIN_NAME,
  classId: VIP_ADMIN_CLASS,
  mobile: '',
  parentPhone: '',
  feeAmount: '',
  feeDueDate: '',
  feePaid: true,
  isVIP: true,
  isAdmin: true,
  specialAccess: true,
};

/** True if the given roll number is the VIP admin */
export const isVIPRoll = (roll: string) => roll === VIP_ADMIN_ROLL;

/**
 * Ensures the VIP player record exists in Firebase — ALWAYS overwrites to keep name current.
 */
export const ensureVIPPlayerExists = async () => {
  try {
    const db = getDatabase(app);
    const vipRef = ref(db, `players/${VIP_ADMIN_CLASS}/${VIP_ADMIN_ROLL}`);
    // Always write — ensures name stays "MR SURAJ ZALKE" even if old record exists
    await set(vipRef, VIP_PLAYER_RECORD);
    await set(ref(db, `classes/${VIP_ADMIN_CLASS}`), true);
    console.log('[VIP] Admin player record synced.');
  } catch (err) {
    console.warn('[VIP] Could not sync VIP player:', err);
  }
};

/**
 * BROADCAST: Write a VIP join signal to a game's Firebase node.
 * Also updates the player's nickname to VIP_ADMIN_NAME in the game.
 * All screens listening will fire the full-screen animation.
 */
export const broadcastVIPJoin = async (gameId: string, playerId?: string) => {
  try {
    const db = getDatabase(app);
    
    // Write the signal with current timestamp
    const signalRef = ref(db, `games/${gameId}/vipJoinSignal`);
    await set(signalRef, {
      name: VIP_ADMIN_NAME,
      roll: VIP_ADMIN_ROLL,
      timestamp: Date.now(),
    });

    // Also update player nickname in the game so it shows correctly
    if (playerId) {
      const nicknameRef = ref(db, `games/${gameId}/players/${playerId}/nickname`);
      const nameRef = ref(db, `games/${gameId}/players/${playerId}/name`);
      await set(nicknameRef, VIP_ADMIN_NAME);
      await set(nameRef, VIP_ADMIN_NAME);
    }

    console.log('[VIP] Broadcast VIP join signal for game', gameId);
  } catch (err) {
    console.warn('[VIP] Could not broadcast VIP join signal:', err);
  }
};

/**
 * LISTEN: Subscribe to VIP join signals for a game.
 * Calls onSignal(adminName) whenever a new VIP joins.
 * Returns an unsubscribe function.
 */
export const listenVIPJoin = (
  gameId: string,
  onSignal: (adminName: string) => void
): (() => void) => {
  const db = getDatabase(app);
  const signalRef = ref(db, `games/${gameId}/vipJoinSignal`);

  // Record the time we started listening — ignore any signal older than this
  const subscribeTime = Date.now();
  let lastSignalTimestamp = 0;

  const handler = onValue(signalRef, (snapshot) => {
    if (!snapshot.exists()) return;
    const data = snapshot.val();
    if (!data?.timestamp) return;
    if (data.timestamp <= lastSignalTimestamp) return;
    lastSignalTimestamp = data.timestamp;

    // Fire animation on fresh or recently-published VIP joins
    if (data.timestamp >= subscribeTime - 5000) {
      console.log('[VIP] Signal received:', data.name, data.timestamp);
      onSignal(data.name || VIP_ADMIN_NAME);
    } else {
      console.log('[VIP] Ignored old VIP signal:', data.timestamp, 'subscribeTime:', subscribeTime);
    }
  });

  return () => off(signalRef, 'value', handler);
};

/**
 * Looks up a player by ERP ID (e.g. CO26PCR0340) or plain roll number.
 * For VIP roll, returns the hardcoded record without hitting the DB.
 * Players may be keyed by their full PRN (CO26PCR0340) or by the 4-digit
 * roll (0272); both are tried, most-specific first.
 */
export const lookupPlayer = async (
  input: string
): Promise<{ name: string; classId: string; rollNo: string } | null> => {
  // Parse ERP ID or plain roll
  const parsed = parseERPId(input);
  if (!parsed) return null;

  // VIP shortcut — never blocked by DB
  if (isVIPRoll(parsed.rollNo)) {
    return { name: VIP_ADMIN_NAME, classId: VIP_ADMIN_CLASS, rollNo: VIP_ADMIN_ROLL };
  }

  // DB keys to try, most-specific first: full PRN (CO26PCR0340), then 4-digit roll (0272)
  const keys = Array.from(new Set([parsed.erpId, parsed.rollNo].filter(Boolean)));

  try {
    const db = getDatabase(app);
    const playersRef = ref(db, 'players');
    const snapshot = await get(playersRef);

    if (snapshot.exists()) {
      const allClasses = snapshot.val();
      for (const cId in allClasses) {
        for (const key of keys) {
          if (allClasses[cId] && allClasses[cId][key]) {
            return {
              name: allClasses[cId][key].name,
              classId: cId,
              rollNo: key,
            };
          }
        }
      }
    }
    return null;
  } catch (err) {
    console.error('[lookupPlayer] Error:', err);
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// ERP ID Parser
// ─────────────────────────────────────────────────────────────────────────────

/**
 * PCCOER ERP ID format: {BranchCode}{YY}PCR{4-digit-roll}
 * Examples:
 *   CO26PCR0340  → branch CO (Computer),  roll 0340
 *   IT26PCR0115  → branch IT (I.T.),       roll 0115
 *   ME26PCR0022  → branch ME (Mechanical), roll 0022
 *   CE26PCR0088  → branch CE (Civil),      roll 0088
 *   EE26PCR0051  → branch EE (Electrical), roll 0051
 *   EX26PCR0010  → branch EX (Electronics),roll 0010
 *
 * Also accepts plain 4-digit roll numbers (backward compatibility)
 * and the legacy 6-digit admin roll (051107).
 */

export const BRANCH_MAP: Record<string, string> = {
  CO:  'Computer Engineering',
  IT:  'Information Technology',
  ME:  'Mechanical Engineering',
  CE:  'Civil Engineering',
  EE:  'Electrical Engineering',
  EX:  'Electronics Engineering',
  CS:  'Computer Science',
  AI:  'AI & Data Science',
  ET:  'Electronics & Telecom',
};

export interface ParsedERPId {
  /** Raw input as entered */
  raw: string;
  /** Full ERP ID / PRN, e.g. "CO26PCR0340" (empty for plain roll numbers) */
  erpId: string;
  /** 4-digit roll number string e.g. "0340" */
  rollNo: string;
  /** Branch code e.g. "CO" */
  branchCode: string;
  /** Human-readable branch name */
  branchName: string;
  /** Year suffix e.g. "26" */
  year: string;
  /** True if input matched ERP format */
  isERP: boolean;
}

/** ERP pattern: 2-letter branch + 2-digit year + PCR + 4 digits */
const ERP_REGEX = /^([A-Z]{2})(\d{2})PCR(\d{4})$/i;

/**
 * Parse a full ERP ID or a plain roll number.
 * Returns null only if input is completely unrecognisable.
 */
export function parseERPId(input: string): ParsedERPId | null {
  const cleaned = input.trim().toUpperCase();
  if (!cleaned) return null;

  // 1. Full ERP ID: CO26PCR0340
  const erpMatch = cleaned.match(ERP_REGEX);
  if (erpMatch) {
    const [, branchCode, year, rollNo] = erpMatch;
    return {
      raw: input,
      erpId: cleaned,
      rollNo,
      branchCode,
      branchName: BRANCH_MAP[branchCode] || `${branchCode} Branch`,
      year,
      isERP: true,
    };
  }

  // 2. Plain 4-digit roll number (e.g. "0340")
  if (/^\d{4}$/.test(cleaned)) {
    return {
      raw: input,
      erpId: '',
      rollNo: cleaned,
      branchCode: '',
      branchName: '',
      year: '',
      isERP: false,
    };
  }

  // 3. Legacy 6-digit admin roll (051107)
  if (/^\d{6}$/.test(cleaned)) {
    return {
      raw: input,
      erpId: '',
      rollNo: cleaned,
      branchCode: '',
      branchName: '',
      year: '',
      isERP: false,
    };
  }

  return null;
}

/**
 * Returns true if the input is a valid ERP ID or recognised roll number.
 */
export function isValidERPInput(input: string): boolean {
  return parseERPId(input) !== null;
}

/**
 * Extract just the roll number string from any ERP/roll input.
 * Used as the DB key (players/{classId}/{rollNo}).
 */
export function extractRollNo(input: string): string | null {
  return parseERPId(input)?.rollNo ?? null;
}
