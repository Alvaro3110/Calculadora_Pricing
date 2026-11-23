"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
} from "lucide-react";

import { calculateOperation } from "@/engine/calculator";
import { UI_VISIBILITY, formatProductLabel } from "@/lib/ui-visibility";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SimulatorInputPanel } from "@/components/simulator/input-panel";
import {
  enqueueOperationForPortfolio,
  stageOperationForRelationship,
} from "@/components/simulator/operation-bridge";
import { SimulatorResultsPanel } from "@/components/simulator/results-panel";
import {
  DEFAULT_SIMULATOR_STATE,
  formStateToOperationInput,
  type OperationResult,
  type SimulatorFormState,
} from "@/components/simulator/types";

interface UndoSnapshot {
  state: SimulatorFormState;
  label: string;
}

type SimulatorStep = "input" | "results";

export function SimulatorWorkspace() {
  const router = useRouter();
  const [step, setStep] = React.useState<SimulatorStep>("input");
  const [formState, setFormState] = React.useState<SimulatorFormState>(
    DEFAULT_SIMULATOR_STATE
  );
  const [undoSnapshot, setUndoSnapshot] = React.useState<UndoSnapshot | null>(
    null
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

  const handleFormChange = React.useCallback((next: SimulatorFormState) => {
    setUndoSnapshot(null);
    setFormState(next);
  }, []);

  const handleApplyLever = React.useCallback(
    (nextState: SimulatorFormState, actionLabel: string) => {
      setUndoSnapshot((prev) =>
        prev
          ? { state: prev.state, label: actionLabel }
          : { state: formState, label: actionLabel }
      );
      setFormState(nextState);
    },
    [formState]
  );

  const handleUndo = React.useCallback(() => {
    if (!undoSnapshot) return;
    setFormState(undoSnapshot.state);
    setUndoSnapshot(null);
  }, [undoSnapshot]);

  const handleReset = React.useCallback(() => {
    setUndoSnapshot(null);
    setFormState(DEFAULT_SIMULATOR_STATE);
  }, []);

  const handleGoToResults = React.useCallback(() => {
    setStep("results");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleEditParameters = React.useCallback(() => {
    setStep("input");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleSendToPortfolio = React.useCallback(() => {
    enqueueOperationForPortfolio(formState);
    router.push("/portfolio");
  }, [formState, router]);

  const handleSendToRelationship = React.useCallback(() => {
    stageOperationForRelationship(formState);
    router.push("/relacionamento");
  }, [formState, router]);

  const isInputStep = step === "input";
  const isResultsStep = step === "results";

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Stepper de 2 Etapas */}
      <nav
        aria-label="Etapas do Simulador"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 shadow-none"
      >
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant={isInputStep ? "default" : "ghost"}
            size="sm"
            onClick={handleEditParameters}
            aria-current={isInputStep ? "step" : undefined}
            className={cn(
              "h-8 gap-2 whitespace-nowrap text-xs font-medium",
              isInputStep
                ? "bg-[#CC092F] text-white hover:bg-[#B8082A]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Badge
              variant={isInputStep ? "secondary" : "outline"}
              className={cn(
                "flex size-5 items-center justify-center rounded-full p-0 font-numeric text-[11px] tabular-nums",
                isInputStep
                  ? "border-transparent bg-white/20 text-white"
                  : "border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/40 dark:text-emerald-400"
              )}
            >
              {isResultsStep ? <Check className="size-3" /> : "1"}
            </Badge>
            <span>1. Parâmetros da Operação</span>
          </Button>

          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground/60"
          />

          <Button
            type="button"
            variant={isResultsStep ? "default" : "ghost"}
            size="sm"
            onClick={handleGoToResults}
            aria-current={isResultsStep ? "step" : undefined}
            className={cn(
              "h-8 gap-2 whitespace-nowrap text-xs font-medium",
              isResultsStep
                ? "bg-[#CC092F] text-white hover:bg-[#B8082A]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Badge
              variant={isResultsStep ? "secondary" : "outline"}
              className={cn(
                "flex size-5 items-center justify-center rounded-full p-0 font-numeric text-[11px] tabular-nums",
                isResultsStep
                  ? "border-transparent bg-white/20 text-white"
                  : "border-border bg-muted/60 text-muted-foreground"
              )}
            >
              2
            </Badge>
            <span>2. Resultado, DRE &amp; Fluxo</span>
          </Button>
        </div>

        <div className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
          <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
            Etapa {isInputStep ? "1" : "2"} de 2
          </Badge>
          <span className="max-w-[260px] truncate">
            {isInputStep
              ? "Configure os dados estruturais antes de calcular"
              : formState.operationName?.trim() || formatProductLabel(formState.product)}
          </span>
        </div>
      </nav>

      {/* Etapa 1: Parâmetros da Operação (Tela Cheia) */}
      {isInputStep ? (
        <div className="w-full min-w-0">
          <SimulatorInputPanel
            value={formState}
            onChange={handleFormChange}
            onReset={handleReset}
            onCalculate={handleGoToResults}
          />
        </div>
      ) : (
        /* Etapa 2: Resultado, DRE & Fluxo (Tela Cheia) */
        <div className="w-full min-w-0 space-y-4">
          {calculation.error || !calculation.result ? (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <div className="col-start-2 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <AlertTitle>Parâmetros inválidos na simulação</AlertTitle>
                  <AlertDescription>
                    {calculation.error ??
                      "Verifique os campos preenchidos na Etapa 1."}
                  </AlertDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleEditParameters}
                  className="bg-background text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  Editar Parâmetros
                </Button>
              </div>
            </Alert>
          ) : (
            <SimulatorResultsPanel
              result={calculation.result}
              operationName={formState.operationName}
              formState={formState}
              onApplyInput={handleApplyLever}
              canUndo={undoSnapshot !== null}
              undoLabel={undoSnapshot?.label ?? null}
              onUndo={handleUndo}
              onEditParameters={handleEditParameters}
              onSendToPortfolio={
                UI_VISIBILITY.showPortfolio ? handleSendToPortfolio : undefined
              }
              onSendToRelationship={handleSendToRelationship}
            />
          )}
        </div>
      )}
    </div>
  );
}
