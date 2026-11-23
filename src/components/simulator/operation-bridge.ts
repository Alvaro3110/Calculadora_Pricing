import type { SimulatorFormState } from './types';

export type SimulatorInput = SimulatorFormState;

const PORTFOLIO_QUEUE_KEY = 'calcrent:bridge:portfolio-operation:v1';
const RELATIONSHIP_STAGE_KEY = 'calcrent:bridge:relationship-operation:v1';

function isValidSimulatorInput(value: unknown): value is SimulatorInput {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.segment === 'string' &&
    typeof candidate.product === 'string' &&
    typeof candidate.principal === 'number' &&
    Number.isFinite(candidate.principal) &&
    typeof candidate.termMonths === 'number' &&
    Number.isFinite(candidate.termMonths) &&
    typeof candidate.spreadAnnualPct === 'number' &&
    Number.isFinite(candidate.spreadAnnualPct) &&
    typeof candidate.rating === 'number' &&
    Number.isFinite(candidate.rating)
  );
}

function writeStorageItem(key: string, input: SimulatorInput): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(input));
    return true;
  } catch {
    return false;
  }
}

function consumeStorageItem(key: string): SimulatorInput | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    window.localStorage.removeItem(key);
    const parsed: unknown = JSON.parse(raw);
    return isValidSimulatorInput(parsed) ? parsed : null;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore storage cleanup errors
    }
    return null;
  }
}

/**
 * Salva a operação simulada para ser importada automaticamente ao abrir `/portfolio`.
 */
export function enqueueOperationForPortfolio(input: SimulatorInput): boolean {
  return writeStorageItem(PORTFOLIO_QUEUE_KEY, input);
}

/**
 * Lê e limpa a operação pendente para `/portfolio` (consumo único ao montar).
 */
export function consumeQueuedPortfolioOperation(): SimulatorInput | null {
  return consumeStorageItem(PORTFOLIO_QUEUE_KEY);
}

/**
 * Salva a operação simulada para ser carregada como "Nova Operação" em `/relacionamento`.
 */
export function stageOperationForRelationship(input: SimulatorInput): boolean {
  return writeStorageItem(RELATIONSHIP_STAGE_KEY, input);
}

/**
 * Lê e limpa a operação pendente para `/relacionamento` (consumo único ao montar).
 */
export function consumeStagedRelationshipOperation(): SimulatorInput | null {
  return consumeStorageItem(RELATIONSHIP_STAGE_KEY);
}
