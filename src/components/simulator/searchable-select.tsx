"use client";

import * as React from "react";
import { cn } from "cn";
import { Check, ChevronsUpDown, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface SearchableSelectOption {
  value: string;
  label: string;
  badge?: string;
  group?: string;
  searchText?: string;
}

export interface SearchableSelectProps {
  id?: string;
  value: string;
  options: readonly SearchableSelectOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  layout?: "list" | "grid";
  align?: "start" | "center" | "end";
  triggerClassName?: string;
  contentClassName?: string;
  mono?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/,/g, ".")
    .trim();
}

export function SearchableSelect({
  id,
  value,
  options,
  onValueChange,
  placeholder,
  searchPlaceholder = "Buscar opção...",
  emptyText = "Nenhuma opção encontrada",
  layout = "list",
  align = "end",
  triggerClassName,
  contentClassName,
  mono = false,
  disabled = false,
  ariaLabel,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const selected = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = React.useMemo(() => {
    const normalizedQuery = normalizeSearch(query);
    if (!normalizedQuery) return options;
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return options.filter((opt) => {
      const haystack = normalizeSearch(
        `${opt.label} ${opt.value} ${opt.group ?? ""} ${opt.searchText ?? ""}`
      );
      return tokens.every((token) => haystack.includes(token));
    });
  }, [options, query]);

  const safeActiveIndex =
    filteredOptions.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), filteredOptions.length - 1);

  const groupedSections = React.useMemo(() => {
    if (layout !== "list") return [];
    const sections: Array<{
      group: string | null;
      items: Array<{ option: SearchableSelectOption; index: number }>;
    }> = [];
    const byGroup = new Map<
      string,
      Array<{ option: SearchableSelectOption; index: number }>
    >();

    filteredOptions.forEach((option, index) => {
      const groupKey = option.group ?? "";
      let bucket = byGroup.get(groupKey);
      if (!bucket) {
        bucket = [];
        byGroup.set(groupKey, bucket);
        sections.push({
          group: option.group ?? null,
          items: bucket,
        });
      }
      bucket.push({ option, index });
    });

    return sections;
  }, [filteredOptions, layout]);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setQuery("");
      const currentIdx = options.findIndex((opt) => opt.value === value);
      setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }

  function handleSelectOption(nextValue: string) {
    onValueChange(nextValue);
    setOpen(false);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }

    if (filteredOptions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const step = layout === "grid" ? 5 : 1;
      setActiveIndex((prev) =>
        Math.min(filteredOptions.length - 1, Math.max(0, prev) + step)
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const step = layout === "grid" ? 5 : 1;
      setActiveIndex((prev) => Math.max(0, Math.max(0, prev) - step));
    } else if (e.key === "ArrowRight" && layout === "grid") {
      e.preventDefault();
      setActiveIndex((prev) =>
        Math.min(filteredOptions.length - 1, Math.max(0, prev) + 1)
      );
    } else if (e.key === "ArrowLeft" && layout === "grid") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, Math.max(0, prev) - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const targetOption =
        filteredOptions[safeActiveIndex >= 0 ? safeActiveIndex : 0];
      if (targetOption) {
        handleSelectOption(targetOption.value);
      }
    }
  }

  const countLabel =
    filteredOptions.length === options.length
      ? `${options.length} ${options.length === 1 ? "opção" : "opções"}`
      : `${filteredOptions.length} de ${options.length} ${
          options.length === 1 ? "opção" : "opções"
        }`;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={ariaLabel}
            disabled={disabled}
            title={selected?.label ?? value}
            className={cn(
              "h-9 w-full justify-between gap-2 border-input bg-background px-2.5 text-left text-xs font-normal shadow-2xs transition-colors hover:border-foreground/30 hover:bg-background focus-visible:border-[#CC092F] focus-visible:ring-[#CC092F]/15 dark:bg-card",
              mono && "font-mono tabular-nums",
              triggerClassName
            )}
          />
        }
      >
        <span className="min-w-0 flex-1 truncate">
          {selected?.label ?? placeholder ?? value}
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>

      <PopoverContent
        align={align}
        side="bottom"
        sideOffset={4}
        className={cn(
          "gap-0 p-0",
          layout === "grid"
            ? "w-[272px]"
            : "w-[min(440px,calc(100vw-2rem))]",
          contentClassName
        )}
      >
        <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <Input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-7 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Limpar busca"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                searchInputRef.current?.focus();
              }}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3" />
            </Button>
          )}
        </div>

        <div
          className={cn(
            "overflow-y-auto",
            layout === "grid" ? "max-h-64 p-2" : "max-h-72 p-1.5"
          )}
        >
          {filteredOptions.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-muted-foreground">
              {emptyText}
            </div>
          ) : layout === "grid" ? (
            <div className="grid grid-cols-5 gap-1">
              {filteredOptions.map((option, index) => {
                const isSelected = option.value === value;
                const isHighlighted = index === safeActiveIndex;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant={isSelected ? "default" : "ghost"}
                    size="xs"
                    aria-pressed={isSelected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleSelectOption(option.value)}
                    className={cn(
                      "h-7 justify-center font-mono text-xs tabular-nums",
                      isSelected
                        ? "bg-[#CC092F] text-white hover:bg-[#B8082A]"
                        : isHighlighted && "bg-muted text-foreground"
                    )}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {groupedSections.map((section) => (
                <div key={section.group ?? "__ungrouped"} className="space-y-0.5">
                  {section.group && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {section.group}
                    </div>
                  )}
                  {section.items.map(({ option, index }) => {
                    const isSelected = option.value === value;
                    const isHighlighted = index === safeActiveIndex;
                    return (
                      <Button
                        key={option.value}
                        type="button"
                        variant="ghost"
                        aria-pressed={isSelected}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => handleSelectOption(option.value)}
                        className={cn(
                          "h-auto w-full justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-normal whitespace-normal leading-snug",
                          isSelected
                            ? "bg-[#CC092F]/10 font-medium text-[#CC092F] hover:bg-[#CC092F]/15 hover:text-[#CC092F] dark:bg-[#CC092F]/20 dark:text-red-300"
                            : isHighlighted && "bg-muted text-foreground"
                        )}
                      >
                        <span className="min-w-0 flex-1 break-words">
                          {option.label}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {option.badge && (
                            <span className="rounded border border-border/70 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                              {option.badge}
                            </span>
                          )}
                          <Check
                            className={cn(
                              "size-3.5 shrink-0",
                              isSelected ? "opacity-100" : "opacity-0"
                            )}
                          />
                        </span>
                      </Button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-2.5 py-1.5 text-[10px] text-muted-foreground">
          <span>{countLabel}</span>
          {selected && (
            <span className="max-w-[190px] truncate font-medium text-foreground/80">
              {selected.label}
            </span>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
