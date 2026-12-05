// Configurable university policy. Defaults are generic placeholders; override via
// Settings (DB key "policy", edited by Super Admin) or POLICY_JSON env (see docs/CONFIGURATION.md).
export interface GradeBand {
  min: number;
  letter: string;
  points: number;
}
export interface Policy {
  grading: { bands: GradeBand[]; passMark: number; maxPoints: number };
  attendance: { minPercent: number };
  enrollment: { maxCreditsPerSemester: number; minCreditsPerSemester: number };
  library: {
    loanDays: number;
    maxBooksStudent: number;
    maxBooksStaff: number;
    finePerDay: number;
    maxFine: number;
  };
  admission: {
    minPercentage: number;
    meritWeights: { academic: number; test: number; interview: number };
  };
  scholarship: {
    meritMinCgpa: number;
    meritPercentOff: number;
    needBasedMaxIncome: number;
    needBasedPercentOff: number;
  };
  fees: { lateFeePercent: number; dueDays: number; currency: string };
  hostel: { maxAllocationsPerStudent: number };
}
export const defaultPolicy: Policy = {
  grading: {
    bands: [
      { min: 85, letter: "A", points: 4.0 },
      { min: 80, letter: "A-", points: 3.7 },
      { min: 75, letter: "B+", points: 3.3 },
      { min: 70, letter: "B", points: 3.0 },
      { min: 65, letter: "B-", points: 2.7 },
      { min: 60, letter: "C+", points: 2.3 },
      { min: 55, letter: "C", points: 2.0 },
      { min: 50, letter: "D", points: 1.0 },
      { min: 0, letter: "F", points: 0 },
    ],
    passMark: 50,
    maxPoints: 4.0,
  },
  attendance: { minPercent: 75 },
  enrollment: { maxCreditsPerSemester: 21, minCreditsPerSemester: 9 },
  library: {
    loanDays: 14,
    maxBooksStudent: 3,
    maxBooksStaff: 8,
    finePerDay: 1,
    maxFine: 100,
  },
  admission: {
    minPercentage: 50,
    meritWeights: { academic: 0.6, test: 0.3, interview: 0.1 },
  },
  scholarship: {
    meritMinCgpa: 3.5,
    meritPercentOff: 25,
    needBasedMaxIncome: 30000,
    needBasedPercentOff: 50,
  },
  fees: { lateFeePercent: 2, dueDays: 30, currency: "USD" },
  hostel: { maxAllocationsPerStudent: 1 },
};
const merge = (a: any, b: any): any => {
  if (!b || typeof b !== "object" || Array.isArray(b))
    return b === undefined ? a : b;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = merge(a?.[k], b[k]);
  return o;
};
let cached: Policy | null = null;
export function envPolicy(): Policy {
  let p = defaultPolicy;
  if (process.env.POLICY_JSON) {
    try {
      p = merge(p, JSON.parse(process.env.POLICY_JSON));
    } catch {
      /* ignore invalid */
    }
  }
  return p;
}
export async function getPolicy(): Promise<Policy> {
  if (cached) return cached;
  const { Setting } = await import("../models");
  const doc: any = await Setting.findOne({ key: "policy" }).lean();
  cached = merge(envPolicy(), doc?.value);
  return cached!;
}
export function resetPolicyCache() {
  cached = null;
}
