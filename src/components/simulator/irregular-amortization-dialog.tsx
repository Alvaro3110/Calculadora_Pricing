"use client";

import * as React from "react";
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatPercent } from "@/components/simulator/types";

export interface IrregularAmortizationDialogProps {
  principal: number;
  termMonths: number;
  currency: string;
  customAmortizations: Record<number, number>;
  onSave: (next: Record<number, number>) => void;
  triggerLabel?: string;
}

interface DraftRow {
  id: number;
  month: number;
  amount: number;
}

const TOLERANCE = 0.01;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildInitialRows(
  customAmortizations: Record<number, number>,
  principal: number,
  termMonths: number
): DraftRow[] {
  const entries = Object.entries(customAmortizations)
    .map(([m, v]) => [Number(m), Number(v)] as const)
    .filter(([m, v]) => Number.isInteger(m) && m >= 1 && m <= termMonths && v > 0)
    .sort((a, b) => a[0] - b[0]);

  if (entries.length > 0) {
    return entries.map(([month, amount], idx) => ({
      id: idx + 1,
      month,
      amount: round2(amount),
    }));
  }

  return [
    {
      id: 1,
      month: termMonths,
      amount: round2(principal),
    },
  ];
}

export function IrregularAmortizationDialog({
  principal,
  termMonths,
  currency,
  customAmortizations,
  onSave,
  triggerLabel = "Editar Cronograma Irregular",
}: IrregularAmortizationDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [rows, setRows] = React.useState<DraftRow[]>(() =>
    buildInitialRows(customAmortizations, principal, termMonths)
  );
  const nextIdRef = React.useRef(100);

  const safePrincipal = Math.max(1, Number.isFinite(principal) ? principal : 1);
  const safeTerm = Math.max(1, Math.min(180, Math.round(termMonths || 1)));

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      const initial = buildInitialRows(customAmortizations, safePrincipal, safeTerm);
      nextIdRef.current = initial.length + 100;
      setRows(initial);
    }
    setOpen(nextOpen);
  }

  const totalAllocated = rows.reduce(
    (acc, row) => acc + (Number.isFinite(row.amount) && row.amount > 0 ? row.amount : 0),
    0
  );
  const remaining = round2(safePrincipal - totalAllocated);
  const isBalanced = Math.abs(remaining) < TOLERANCE;

  const seenMonths = new Set<number>();
  const duplicateMonths = new Set<number>();
  let hasOutOfRangeMonth = false;
  let hasNonPositiveAmount = false;

  for (const row of rows) {
    if (!Number.isInteger(row.month) || row.month < 1 || row.month > safeTerm) {
      hasOutOfRangeMonth = true;
    } else if (seenMonths.has(row.month)) {
      duplicateMonths.add(row.month);
    } else {
      seenMonths.add(row.month);
    }
    if (!Number.isFinite(row.amount) || row.amount <= 0) {
      hasNonPositiveAmount = true;
    }
  }

  const hasValidationErrors =
    rows.length === 0 ||
    hasOutOfRangeMonth ||
    duplicateMonths.size > 0 ||
    hasNonPositiveAmount;
  const canSave = isBalanced && !hasValidationErrors;

  function handleAddRow() {
    const used = new Set(rows.map((r) => r.month));
    let candidateMonth = safeTerm;
    for (let m = 1; m <= safeTerm; m += 1) {
      if (!used.has(m)) {
        candidateMonth = m;
        break;
      }
    }
    const defaultAmount = remaining > TOLERANCE ? remaining : 0;
    const newId = nextIdRef.current;
    nextIdRef.current += 1;

    setRows((prev) => [
      ...prev,
      { id: newId, month: candidateMonth, amount: defaultAmount },
    ]);
  }

  function handleRemoveRow(id: number) {
    setRows((prev) => prev.filter((row) => row.id !== id));
  }

  function handleUpdateMonth(id: number, raw: string) {
    const parsed = Number.parseInt(raw, 10);
    setRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, month: Number.isFinite(parsed) ? parsed : 0 } : row
      )
    );
  }

  function handleUpdateAmount(id: number, raw: string) {
    const parsed = Number.parseFloat(raw);
    setRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, amount: Number.isFinite(parsed) ? parsed : 0 } : row
      )
    );
  }

  function handleDistributeEqual() {
    const months: number[] = [];
    if (safeTerm <= 4) {
      for (let m = 1; m <= safeTerm; m += 1) {
        months.push(m);
      }
    } else {
      for (let m = 3; m <= safeTerm; m += 3) {
        months.push(m);
      }
      if (months[months.length - 1] !== safeTerm) {
        months.push(safeTerm);
      }
    }

    const count = months.length;
    const baseSlice = round2(safePrincipal / count);
    let accumulated = 0;

    const generated: DraftRow[] = months.map((month, idx) => {
      const isLast = idx === count - 1;
      const amount = isLast
        ? round2(safePrincipal - accumulated)
        : baseSlice;
      accumulated = round2(accumulated + amount);
      const id = nextIdRef.current + idx;
      return { id, month, amount };
    });

    nextIdRef.current += count + 1;
    setRows(generated);
  }

  function handlePutRemainingAtEnd() {
    const existingEnd = rows.find((r) => r.month === safeTerm);
    const sumWithoutEnd = rows
      .filter((r) => r.month !== safeTerm)
      .reduce(
        (acc, r) => acc + (Number.isFinite(r.amount) && r.amount > 0 ? r.amount : 0),
        0
      );
    const targetEndAmount = round2(safePrincipal - sumWithoutEnd);
    if (targetEndAmount <= 0) return;

    if (existingEnd) {
      setRows((prev) =>
        prev.map((r) =>
          r.id === existingEnd.id ? { ...r, amount: targetEndAmount } : r
        )
      );
    } else {
      const newId = nextIdRef.current;
      nextIdRef.current += 1;
      setRows((prev) => [
        ...prev,
        { id: newId, month: safeTerm, amount: targetEndAmount },
      ]);
    }
  }

  function handleSave() {
    if (!canSave) return;
    const sorted = [...rows].sort((a, b) => a.month - b.month);
    const map: Record<number, number> = {};
    for (const row of sorted) {
      map[row.month] = round2(row.amount);
    }
    onSave(map);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-center gap-1.5"
          />
        }
      >
        <CalendarRange className="size-3.5" />
        <span>{triggerLabel}</span>
      </DialogTrigger>

      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarRange className="size-4 text-primary" />
            Cronograma de Amortização Irregular
          </DialogTitle>
          <DialogDescription>
            Defina as parcelas de principal por mês (1 a {safeTerm}). A soma das
            amortizações deve fechar exatamente com o principal contratado.
          </DialogDescription>
        </DialogHeader>

        {/* Barra de resumo financeiro */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-2.5 text-xs">
          <div className="space-y-0.5">
            <div className="text-muted-foreground">Principal Alvo</div>
            <div className="font-mono font-semibold tabular-nums">
              {formatCurrency(safePrincipal, currency)}
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground">Total Alocado</div>
            <div className="font-mono font-semibold tabular-nums">
              {formatCurrency(totalAllocated, currency)}
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-muted-foreground">Saldo Pendente</div>
            <div className="flex items-center gap-1.5">
              <span
                className={
                  isBalanced
                    ? "font-mono font-semibold tabular-nums text-emerald-500"
                    : remaining > 0
                      ? "font-mono font-semibold tabular-nums text-amber-500"
                      : "font-mono font-semibold tabular-nums text-destructive"
                }
              >
                {formatCurrency(remaining, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Status de validação */}
        {isBalanced && !hasValidationErrors ? (
          <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-4" />
            <AlertTitle className="flex items-center gap-2">
              Cronograma válido
              <Badge
                variant="outline"
                className="border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
              >
                100% Alocado
              </Badge>
            </AlertTitle>
            <AlertDescription className="text-xs text-emerald-700/90 dark:text-emerald-300/90">
              {rows.length} {rows.length === 1 ? "parcela configurada" : "parcelas configuradas"} somando exatamente o principal.
            </AlertDescription>
          </Alert>
        ) : (
          <Alert
            variant={remaining < -TOLERANCE || hasValidationErrors ? "destructive" : "default"}
            className={
              remaining > TOLERANCE && !hasValidationErrors
                ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : undefined
            }
          >
            <AlertTriangle className="size-4" />
            <AlertTitle className="flex items-center gap-2">
              {remaining < -TOLERANCE
                ? "Soma excede o principal"
                : remaining > TOLERANCE
                  ? "Saldo pendente de alocação"
                  : "Verifique as parcelas"}
              <Badge
                variant={remaining < -TOLERANCE ? "destructive" : "outline"}
                className={
                  remaining > TOLERANCE
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : undefined
                }
              >
                {formatPercent(totalAllocated / safePrincipal, 1)}
              </Badge>
            </AlertTitle>
            <AlertDescription className="text-xs">
              {duplicateMonths.size > 0 &&
                `Meses duplicados: ${Array.from(duplicateMonths).join(", ")}. `}
              {hasOutOfRangeMonth &&
                `Todos os meses devem estar entre 1 e ${safeTerm}. `}
              {hasNonPositiveAmount &&
                "Informe valores positivos para todas as parcelas. "}
              {!isBalanced &&
                (remaining > 0
                  ? `Faltam ${formatCurrency(remaining, currency)} para completar o principal.`
                  : `Excesso de ${formatCurrency(Math.abs(remaining), currency)} sobre o principal.`)}
            </AlertDescription>
          </Alert>
        )}

        {/* Ações rápidas */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={handleDistributeEqual}
          >
            <Sparkles className="size-3" />
            Distribuir Igual
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handlePutRemainingAtEnd}
            disabled={remaining <= TOLERANCE && rows.some((r) => r.month === safeTerm)}
          >
            Colocar Restante no Final (M{safeTerm})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={handleAddRow}
            className="ml-auto"
          >
            <Plus className="size-3" />
            Parcela
          </Button>
        </div>

        {/* Tabela de parcelas */}
        <ScrollArea className="max-h-64 rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Mês (1–{safeTerm})</TableHead>
                <TableHead>Valor ({currency})</TableHead>
                <TableHead className="w-20 text-right">% Princ.</TableHead>
                <TableHead className="w-10 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="py-6 text-center text-xs text-muted-foreground"
                  >
                    Nenhuma parcela adicionada. Use &quot;Distribuir Igual&quot; ou
                    adicione parcelas manualmente.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const invalidMonth =
                    !Number.isInteger(row.month) ||
                    row.month < 1 ||
                    row.month > safeTerm ||
                    duplicateMonths.has(row.month);
                  const invalidAmount = !Number.isFinite(row.amount) || row.amount <= 0;

                  return (
                    <TableRow key={row.id}>
                      <TableCell className="py-1.5">
                        <Input
                          type="number"
                          min={1}
                          max={safeTerm}
                          step={1}
                          value={row.month || ""}
                          aria-invalid={invalidMonth}
                          onChange={(e) => handleUpdateMonth(row.id, e.target.value)}
                          className="h-7 font-mono text-xs tabular-nums"
                        />
                      </TableCell>
                      <TableCell className="py-1.5">
                        <Input
                          type="number"
                          min={0}
                          step="1000"
                          value={row.amount || ""}
                          aria-invalid={invalidAmount}
                          onChange={(e) => handleUpdateAmount(row.id, e.target.value)}
                          className="h-7 font-mono text-xs tabular-nums"
                        />
                      </TableCell>
                      <TableCell className="py-1.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {formatPercent(
                          (Number.isFinite(row.amount) ? row.amount : 0) / safePrincipal,
                          1
                        )}
                      </TableCell>
                      <TableCell className="py-1.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => handleRemoveRow(row.id)}
                          aria-label={`Remover parcela do mês ${row.month}`}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </ScrollArea>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" size="sm" />}>
            Cancelar
          </DialogClose>
          <Button
            type="button"
            size="sm"
            disabled={!canSave}
            onClick={handleSave}
          >
            Salvar Cronograma
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
