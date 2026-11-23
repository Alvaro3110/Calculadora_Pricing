"use client";

import * as React from "react";
import { cn } from "cn";

import { Input } from "@/components/ui/input";

export type AccountingInputMode = "currency" | "percent" | "integer";

const CURRENCY_SYMBOLS: Record<string, string> = {
  BRL: "R$",
  USD: "US$",
  EUR: "€",
  GBP: "£",
  CHF: "CHF",
  JPY: "¥",
};

export function getCurrencySymbol(currency = "BRL"): string {
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? currency.toUpperCase();
}

export function formatAccountingCurrency(
  value: number,
  currency = "BRL",
  decimals = 2
): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  const formatted = Math.abs(value).toLocaleString("pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}${getCurrencySymbol(currency)} ${formatted}`;
}

export function formatAccountingValue(
  value: number | null,
  mode: AccountingInputMode,
  currency = "BRL",
  decimals?: number
): string {
  if (value === null || !Number.isFinite(value)) return "";

  if (mode === "integer") {
    return Math.round(value).toLocaleString("pt-BR", {
      maximumFractionDigits: 0,
    });
  }

  const digits = decimals ?? 2;

  if (mode === "percent") {
    return `${value.toLocaleString("pt-BR", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })}%`;
  }

  return formatAccountingCurrency(value, currency, digits);
}

function formatEditableDraft(
  value: number | null,
  mode: AccountingInputMode,
  decimals?: number
): string {
  if (value === null || !Number.isFinite(value)) return "";

  if (mode === "integer") {
    return String(Math.round(value));
  }

  const digits = decimals ?? 2;
  if (mode === "percent") {
    return value.toFixed(digits).replace(".", ",");
  }

  // Em moeda, mostra sem zeros desnecessários se for inteiro para digitação rápida,
  // ou com vírgula decimal se houver centavos.
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(digits).replace(".", ",");
}

/**
 * Faz parse seguro de entrada numérica no padrão brasileiro ou internacional:
 * - "10000000" -> 10000000
 * - "10.000.000,00" -> 10000000
 * - "R$ 10.000.000,50" -> 10000000.5
 * - "3,25" / "3.25" / "3,25%" -> 3.25
 * - "36" -> 36
 */
export function parseAccountingNumber(
  raw: string,
  mode: AccountingInputMode
): number | null {
  const cleaned = raw
    .replace(/[\s\u00A0]/g, "")
    .replace(/(R\$|US\$|CHF|BRL|USD|EUR|GBP|JPY|[€£¥%])/gi, "")
    .replace(/[^0-9,.-]/g, "");

  if (cleaned === "" || cleaned === "-" || cleaned === "," || cleaned === ".") {
    return null;
  }

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  let normalized = cleaned;

  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Formato pt-BR: 10.000.000,50
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Formato en-US: 10,000,000.50
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    if (commaCount > 1) {
      const lastComma = cleaned.lastIndexOf(",");
      const before = cleaned.slice(0, lastComma).replace(/,/g, "");
      const after = cleaned.slice(lastComma + 1);
      normalized = `${before}.${after}`;
    } else {
      normalized = cleaned.replace(",", ".");
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount > 1 || mode === "integer") {
      // Múltiplos pontos (10.000.000) ou inteiro com separador de milhar
      normalized = cleaned.replace(/\./g, "");
    } else {
      normalized = cleaned;
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return mode === "integer" ? Math.round(parsed) : parsed;
}

type BaseAccountingInputProps = {
  id?: string;
  mode: AccountingInputMode;
  currency?: string;
  decimals?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
};

export type AccountingInputProps =
  | (BaseAccountingInputProps & {
      allowEmpty?: false;
      value: number;
      onValueChange: (value: number) => void;
    })
  | (BaseAccountingInputProps & {
      allowEmpty: true;
      value: number | null;
      onValueChange: (value: number | null) => void;
    });

export function AccountingInput(props: AccountingInputProps) {
  const {
    id,
    mode,
    currency = "BRL",
    decimals,
    min,
    max,
    placeholder,
    disabled,
    className,
    "aria-label": ariaLabel,
  } = props;

  const [focused, setFocused] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const skipCommitOnBlurRef = React.useRef(false);

  const clamp = React.useCallback(
    (num: number): number => {
      let next = mode === "integer" ? Math.round(num) : num;
      if (min !== undefined && next < min) next = min;
      if (max !== undefined && next > max) next = max;
      return next;
    },
    [max, min, mode]
  );

  const commitDraft = React.useCallback(
    (raw: string) => {
      const parsed = parseAccountingNumber(raw, mode);

      if (parsed === null) {
        if (props.allowEmpty) {
          props.onValueChange(null);
        } else {
          const fallback =
            raw.trim() === ""
              ? clamp(min !== undefined && min > 0 ? min : 0)
              : clamp(props.value);
          props.onValueChange(fallback);
        }
        return;
      }

      const clamped = clamp(parsed);
      if (props.allowEmpty) {
        props.onValueChange(clamped);
      } else {
        props.onValueChange(clamped);
      }
    },
    [clamp, min, mode, props]
  );

  const displayValue = focused
    ? draft
    : formatAccountingValue(props.value, mode, currency, decimals);

  return (
    <Input
      id={id}
      type="text"
      inputMode={mode === "integer" ? "numeric" : "decimal"}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={(e) => {
        const inputEl = e.currentTarget;
        skipCommitOnBlurRef.current = false;
        setDraft(formatEditableDraft(props.value, mode, decimals));
        setFocused(true);
        requestAnimationFrame(() => {
          inputEl.select();
        });
      }}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onBlur={() => {
        if (!skipCommitOnBlurRef.current) {
          commitDraft(draft);
        }
        skipCommitOnBlurRef.current = false;
        setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitDraft(draft);
          skipCommitOnBlurRef.current = true;
          setFocused(false);
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          skipCommitOnBlurRef.current = true;
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "h-8 w-full text-right font-mono text-xs tabular-nums",
        className
      )}
    />
  );
}
