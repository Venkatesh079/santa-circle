import { randomInt } from "node:crypto";
import { AppError } from "./store-types.ts";

export type Assignment = { giver: string; recipient: string; revealed: number };
export type ParticipantResetInput = {
  participantId: string;
  revision: number;
  password: string;
  reason: string;
  confirmed: boolean;
  sessionToken: string;
};

export function selectDrawSwap(assignments: Assignment[], participantId: string) {
  const current = assignments.find(row => row.giver === participantId);
  if (!current) throw new AppError("This participant has no active draw.");
  const candidates = assignments.filter(row => row.giver !== participantId && !row.revealed
    && row.recipient !== participantId && current.recipient !== row.giver);
  if (!candidates.length) throw new AppError("No safe swap is available with an undrawn participant. The draw has not been changed.");
  return { current, other: candidates[randomInt(candidates.length)] };
}
