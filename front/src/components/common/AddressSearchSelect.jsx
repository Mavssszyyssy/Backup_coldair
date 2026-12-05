import { CaretDown, MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { translateText } from "../../utils/customerI18n";
import "./SearchableSelect.css";
import "./AddressSearchSelect.css";

const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function AddressSearchSelect({
  id,
  label,
  value = "",
  placeholder = "Choose an option",
  options = [],
  disabled = false,
  onChange,
  className = "",
  language = "English",
}) {
  const panelId = useId();
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const [position, setPosition] = useState(null);
  const [query, setQuery] = useState("");
  const t = (text) => translateText(text, language);
  const items = options.map((option) => {
    if (typeof option === "string") return { value: option, label: option };
    return {
      value: String(option.value ?? option.name ?? option.code ?? ""),
      label: String(option.label ?? option.displayName ?? option.name ?? option.value ?? ""),
    };
  }).filter((item) => item.value && item.label);

  const updatePosition = () => {
    const box = triggerRef.current?.getBoundingClientRect();
    if (!box) return;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    if (box.bottom <= 0 || box.top >= viewportHeight) return setPosition(null);
    const width = Math.min(Math.max(260, box.width), viewportWidth - 16);
    const below = viewportHeight - box.bottom - 8;
    const above = box.top - 8;
    const showAbove = below < 230 && above > below;
    setPosition({
      width,
      left: Math.min(Math.max(8, box.left), viewportWidth - width - 8),
      ...(showAbove ? { bottom: viewportHeight - box.top + 4 } : { top: box.bottom + 4 }),
      maxHeight: Math.min(320, Math.max(0, showAbove ? above : below) - 4),
    });
  };

  const close = () => {
    setPosition(null);
    setQuery("");
  };

  useEffect(() => {
    if (!position) return undefined;
    searchRef.current?.focus();
    const onOutside = (event) => {
      if (!panelRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) close();
    };
    const onScroll = (event) => {
      if (!panelRef.current?.contains(event.target)) updatePosition();
    };
    document.addEventListener("pointerdown", onOutside);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [position]);

  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const matches = items.filter((item) => words.every((word) => normalize(`${item.label} ${item.value}`).includes(word)));
  const selectedLabel = items.find((item) => item.value === String(value))?.label || value || placeholder;
  const searchLabel = `${t("Search")} ${String(label || t("address options")).toLowerCase()}`;

  return <span className={`address-search-select ${className}`.trim()}>
    <button
      id={id}
      ref={triggerRef}
      type="button"
      className="address-search-select__trigger"
      disabled={disabled}
      aria-label={`${label}: ${selectedLabel}`}
      aria-haspopup="dialog"
      aria-expanded={Boolean(position)}
      aria-controls={position ? panelId : undefined}
      onClick={() => {
        if (position) return close();
        setQuery("");
        updatePosition();
      }}
    >
      <span className="address-search-select__value">{selectedLabel}</span>
      <MagnifyingGlass size={18} aria-hidden="true" />
      <CaretDown size={16} aria-hidden="true" />
    </button>
    {position ? createPortal(
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-label={searchLabel}
        className="searchable-select__panel"
        style={position}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close();
            triggerRef.current?.focus();
          }
        }}
      >
        <input
          ref={searchRef}
          type="search"
          maxLength={160}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={searchLabel}
          placeholder={searchLabel}
        />
        <ul role="listbox" aria-label={String(label || t("Address options"))}>
          {matches.map((item) => <li key={item.value}>
            <button
              type="button"
              role="option"
              aria-selected={item.value === String(value)}
              onClick={() => {
                onChange?.(item.value);
                close();
                triggerRef.current?.focus();
              }}
            >{item.label}</button>
          </li>)}
        </ul>
        {!matches.length && <p role="status">{t("No matching records found.")}</p>}
      </div>,
      document.body,
    ) : null}
  </span>;
}
