import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

interface ToolGroup {
  label: string;
  options: string[];
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    label: "Design Software",
    options: [
      "Adobe Illustrator",
      "Adobe Photoshop",
      "Adobe InDesign",
      "Adobe After Effects",
      "Adobe Premiere Pro",
      "Adobe Lightroom",
      "Figma",
      "Canva",
      "CorelDRAW",
    ],
  },
  {
    label: "3D & Motion",
    options: ["Blender", "Cinema 4D", "SketchUp", "Autodesk Maya"],
  },
  {
    label: "Traditional Medium",
    options: [
      "Digital Illustration",
      "Photography",
      "Typography",
      "Hand Lettering",
      "3D Rendering",
      "Photo Manipulation",
      "Motion Graphics",
      "Print Design",
    ],
  },
];

const ALL_PREDEFINED_TOOLS = TOOL_GROUPS.flatMap((group) => group.options);

export function cleanToolName(raw: string): string {
  return raw
    .trim()
    .replace(/\s*·\s*/g, " ")
    .replace(/\s+/g, " ");
}

export function parseToolsValue(raw: string): string[] {
  if (!raw.trim()) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/\s*·\s*/)) {
    const cleaned = cleanToolName(part);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function serializeToolsValue(tools: string[]): string {
  return tools.join(" · ");
}

interface ToolsMultiSelectProps {
  value: string;
  onChange: (nextValue: string) => void;
  savedCustomTools?: string[];
  placeholder?: string;
}

export function ToolsMultiSelect({
  value,
  onChange,
  savedCustomTools = [],
  placeholder = "Select tools or mediums…",
}: ToolsMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sessionCustomTools, setSessionCustomTools] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();

  const selected = useMemo(() => parseToolsValue(value), [value]);
  const selectedKeys = useMemo(
    () => new Set(selected.map((item) => cleanToolName(item).toLowerCase())),
    [selected],
  );

  // Close dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Focus search input when opening
  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setQuery("");
    }
  }, [open]);

  function toggleTool(tool: string) {
    const key = cleanToolName(tool).toLowerCase();
    const exists = selectedKeys.has(key);
    const next = exists
      ? selected.filter((item) => cleanToolName(item).toLowerCase() !== key)
      : [...selected, tool];
    onChange(serializeToolsValue(next));
  }

  function removeTool(tool: string) {
    const key = cleanToolName(tool).toLowerCase();
    const next = selected.filter((item) => cleanToolName(item).toLowerCase() !== key);
    onChange(serializeToolsValue(next));
  }

  function addCustomTool(rawName: string) {
    const cleaned = cleanToolName(rawName);
    if (!cleaned) return;
    const key = cleaned.toLowerCase();

    const predefinedMatch = ALL_PREDEFINED_TOOLS.find(
      (item) => item.toLowerCase() === key,
    );
    const customMatch = knownCustomTools.find(
      (item) => cleanToolName(item).toLowerCase() === key,
    );
    const resolvedName = predefinedMatch ?? customMatch ?? cleaned;

    if (!predefinedMatch && !customMatch) {
      setSessionCustomTools((prev) =>
        prev.some((item) => cleanToolName(item).toLowerCase() === key)
          ? prev
          : [...prev, resolvedName],
      );
    }

    if (!selectedKeys.has(key)) {
      onChange(serializeToolsValue([...selected, resolvedName]));
    }
    setQuery("");
  }

  const normalizedQuery = cleanToolName(query).toLowerCase();

  const knownCustomTools = useMemo(() => {
    const predefinedSet = new Set(ALL_PREDEFINED_TOOLS.map((t) => t.toLowerCase()));
    const map = new Map<string, string>();
    for (const candidate of [...savedCustomTools, ...sessionCustomTools, ...selected]) {
      const cleaned = cleanToolName(candidate);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (predefinedSet.has(key) || map.has(key)) continue;
      map.set(key, cleaned);
    }
    return Array.from(map.values());
  }, [savedCustomTools, sessionCustomTools, selected]);

  const filteredGroups = useMemo(() => {
    return TOOL_GROUPS.map((group) => ({
      label: group.label,
      options: normalizedQuery
        ? group.options.filter((opt) => opt.toLowerCase().includes(normalizedQuery))
        : group.options,
    })).filter((group) => group.options.length > 0);
  }, [normalizedQuery]);

  const filteredCustom = useMemo(() => {
    if (!normalizedQuery) return knownCustomTools;
    return knownCustomTools.filter((item) => item.toLowerCase().includes(normalizedQuery));
  }, [knownCustomTools, normalizedQuery]);

  const cleanedQuery = cleanToolName(query);

  const canAddCustom = useMemo(() => {
    if (!cleanedQuery) return false;
    const key = cleanedQuery.toLowerCase();
    const inPredefined = ALL_PREDEFINED_TOOLS.some((opt) => opt.toLowerCase() === key);
    const inKnownCustom = knownCustomTools.some(
      (item) => cleanToolName(item).toLowerCase() === key,
    );
    const inSelected = selectedKeys.has(key);
    return !inPredefined && !inKnownCustom && !inSelected;
  }, [cleanedQuery, knownCustomTools, selectedKeys]);

  return (
    <div ref={containerRef} className="relative mt-1.5 w-full">
      {/* Trigger Field with Selected Chips */}
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((prev) => !prev);
          }
        }}
        className={`flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-sm transition outline-none ${
          open
            ? "border-neutral-950 ring-1 ring-neutral-950/10"
            : "border-neutral-200 hover:border-neutral-400"
        }`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {selected.length === 0 ? (
            <span className="px-1 text-neutral-400">{placeholder}</span>
          ) : (
            selected.map((tool) => (
              <span
                key={tool}
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-900"
              >
                <span className="truncate">{tool}</span>
                <button
                  type="button"
                  aria-label={`Remove ${tool}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeTool(tool);
                  }}
                  className="rounded p-0.5 text-neutral-500 transition hover:bg-neutral-200 hover:text-neutral-950"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))
          )}
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform duration-150 ${
            open ? "rotate-180 text-neutral-950" : ""
          }`}
          aria-hidden="true"
        />
      </div>

      {/* Dropdown Panel */}
      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-[0_14px_34px_-12px_rgba(0,0,0,0.16)]"
        >
          {/* Search Input */}
          <div className="flex items-center gap-2 border-b border-neutral-100 px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (canAddCustom) {
                    addCustomTool(query);
                  }
                }
              }}
              placeholder="Search tools or type custom…"
              className="w-full bg-transparent text-sm text-neutral-900 placeholder:text-neutral-400 outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-64 overflow-y-auto p-1.5">
            {filteredCustom.length > 0 && (
              <div className="mb-1.5">
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  Custom
                </p>
                {filteredCustom.map((tool) => {
                  const isChecked = selectedKeys.has(tool.toLowerCase());
                  return (
                    <button
                      key={tool}
                      type="button"
                      role="option"
                      aria-selected={isChecked}
                      onClick={() => toggleTool(tool)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-neutral-900 transition hover:bg-neutral-100"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                          isChecked
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-300 bg-white"
                        }`}
                      >
                        {isChecked && <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />}
                      </span>
                      <span className="truncate">{tool}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredGroups.map((group) => (
              <div key={group.label} className="mb-1.5 last:mb-0">
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  {group.label}
                </p>
                {group.options.map((tool) => {
                  const isChecked = selectedKeys.has(tool.toLowerCase());
                  return (
                    <button
                      key={tool}
                      type="button"
                      role="option"
                      aria-selected={isChecked}
                      onClick={() => toggleTool(tool)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm text-neutral-900 transition hover:bg-neutral-100"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                          isChecked
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-300 bg-white"
                        }`}
                      >
                        {isChecked && <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />}
                      </span>
                      <span className="truncate">{tool}</span>
                    </button>
                  );
                })}
              </div>
            ))}

            {filteredGroups.length === 0 && filteredCustom.length === 0 && !canAddCustom && (
              <p className="px-3 py-4 text-center text-xs text-neutral-400">
                No matching tools found.
              </p>
            )}

            {canAddCustom && (
              <div
                className={
                  filteredGroups.length > 0 || filteredCustom.length > 0
                    ? "mt-1.5 border-t border-neutral-100 pt-1.5"
                    : ""
                }
              >
                <button
                  type="button"
                  onClick={() => addCustomTool(query)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-neutral-900 transition hover:bg-neutral-100"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0 text-neutral-600" aria-hidden="true" />
                  <span>Add &ldquo;{cleanedQuery}&rdquo;</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
