"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { calculateOperation } from "@/engine/calculator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SimulatorInputPanel } from "@/components/simulator/input-panel";
import { SimulatorResultsPanel } from "@/components/simulator/results-panel";
import {
  DEFAULT_SIMULATOR_STATE,
  formStateToOperationInput,
  type OperationResult,
  type SimulatorFormState,
} from "@/components/simulator/types";

export function SimulatorWorkspace() {
  const [formState, setFormState] = React.useState<SimulatorFormState>(
    DEFAULT_SIMULATOR_STATE
  );

  const calculation = React.useMemo<{
    result: OperationResult | null;
    error: string | null;
  }>(() => {
    try {
      const opInput = formStateToOperationInput(formState);
      const result = calculateOperation(opInput);
      return { result, error: null };
    } catch (err) {
      return {
        result: null,
        error:
          err instanceof Error
            ? err.message
            : "Erro inesperado ao calcular operação.",
      };
    }
  }, [formState]);

  const handleReset = React.useCallback(() => {
    setFormState(DEFAULT_SIMULATOR_STATE);
  }, []);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
      {/* Coluna Esquerda (420px fixos em desktop): Painel INPUT */}
      <div className="lg:sticky lg:top-16">
        <SimulatorInputPanel
          value={formState}
          onChange={setFormState}
          onReset={handleReset}
        />
      </div>

      {/* Coluna Direita (Fluida): Painel RESULTADO & FLUXO */}
      <div className="min-w-0 space-y-4">
        {calculation.error || !calculation.result ? (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertTitle>Parâmetros inválidos na simulação</AlertTitle>
            <AlertDescription>
              {calculation.error ?? "Verifique os campos preenchidos no painel de entrada."}
            </AlertDescription>
          </Alert>
        ) : (
          <SimulatorResultsPanel
            result={calculation.result}
            operationName={formState.operationName}
          />
        )}
      </div>
    </div>
  );
}
