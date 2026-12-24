'use client';

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import Image from '@/components/ui/MffImage';
import { Check, ChevronDown, Circle, Search } from 'lucide-react';
import {
  filterCardSelectOptions,
  findCardSelectTypeahead,
  getCardMenuPosition,
  nextCardSelectIndex,
  type CardMenuPosition,
  type CardSelectOption,
} from '../../lib/cardSelectMenu';
import styles from './CardSelect.module.css';

export type { CardSelectOption } from '../../lib/cardSelectMenu';

export type CardSelectProps = {
  label: string;
  value: string;
  options: CardSelectOption[];
  onChange: (value: string) => void;
  /** `box` is the standard field; `inline` is bare text inside a dense card. */
  variant?: 'inline' | 'box' | 'color' | 'portrait' | 'icon';
  disabled?: boolean;
  /** Muted trigger text while no option matches the value. */
  placeholder?: string;
  /** Decorative icon in front of the trigger text. */
  leadingIcon?: ReactNode;
  fallbackIcon?: ReactNode;
  searchable?: boolean;
  menuTitle?: string;
  triggerText?: string;
  /** Defaults to the modal dialog around the trigger, then the page body. */
  portalContainer?: RefObject<HTMLElement | null>;
  menuClassName?: string;
  /** Lets the menu grow wider than a narrow trigger so option labels stay on one line. */
  menuMinWidth?: number;
  renderOptionIcon?: (option: CardSelectOption) => ReactNode;
  renderOptionLabel?: (option: CardSelectOption) => ReactNode;
};

const menuOpenedEvent = 'mff-card-select-open';

function OptionIcons({ icons }: { icons: CardSelectOption['trailingIcons'] }) {
  if (!icons?.length) return null;
  return <span className={styles.trailingIcons}>
    {icons.map((icon) => <Image key={`${icon.src}:${icon.label}`} src={icon.src} alt={icon.label} title={icon.label} width={20} height={20} unoptimized />)}
  </span>;
}

export function CardSelect({ label, value, options, onChange, variant = 'inline', disabled = false, placeholder = '선택', leadingIcon, fallbackIcon, searchable = false, menuTitle, triggerText, portalContainer, menuClassName, menuMinWidth, renderOptionIcon, renderOptionLabel }: CardSelectProps) {
  const id = useId();
  const listId = `${id}-listbox`;
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeValue, setActiveValue] = useState(value);
  const [position, setPosition] = useState<CardMenuPosition | null>(null);
  const portrait = variant === 'portrait';
  const iconTrigger = variant === 'icon';
  const colorTrigger = variant === 'color';
  const triggerIconSize = portrait ? 40 : iconTrigger ? 22 : 17;
  const compactPortrait = portrait && Boolean(triggerText);
  const optionIconSize = compactPortrait ? 30 : portrait ? 36 : iconTrigger ? 22 : 18;
  const selected = options.find((option) => option.value === value);
  const selectedLabel = selected ? renderOptionLabel?.(selected) ?? selected.label : placeholder;
  const iconDescription = triggerText ? undefined : selected?.trailingIcons?.map(({ label: iconLabel }) => iconLabel).join(', ');
  const filtered = useMemo(() => filterCardSelectOptions(options, query), [options, query]);
  const positioned = position !== null;
  const enabledIndex = nextCardSelectIndex(filtered, -1, 1);
  const matchedIndex = filtered.findIndex((option) => option.value === activeValue && !option.disabled);
  const activeIndex = matchedIndex >= 0 ? matchedIndex : enabledIndex;
  const activeId = activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined;
  const allDisabled = disabled || options.every((option) => option.disabled);
  const groupHeadings = filtered.filter((option, index) => option.group && option.group !== filtered[index - 1]?.group).length;

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    typeahead.current = { text: '', at: 0 };
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const openMenu = (edge?: 'first' | 'last') => {
    if (allDisabled) return;
    window.dispatchEvent(new CustomEvent(menuOpenedEvent, { detail: id }));
    setQuery('');
    setPosition(null);
    const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled);
    const index = edge === 'first' ? nextCardSelectIndex(options, -1, 1)
      : edge === 'last' ? nextCardSelectIndex(options, 0, -1)
        : selectedIndex >= 0 ? selectedIndex : nextCardSelectIndex(options, -1, 1);
    setActiveValue(options[index]?.value ?? '');
    setOpen(true);
  };

  const chooseOption = (option: CardSelectOption) => {
    if (option.disabled) return;
    if (option.value !== value) onChange(option.value);
    closeMenu(true);
  };

  useEffect(() => { if (disabled) closeMenu(); }, [disabled, closeMenu]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    let frame = 0;
    const reposition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      if (!anchor.width || !anchor.height || anchor.bottom < viewportTop || anchor.top > viewportTop + viewportHeight) {
        closeMenu();
        return;
      }
      const optionsHeight = portrait ? filtered.length * (compactPortrait ? 44 : 52) : filtered.reduce((sum, option) => sum + (option.description ? 54 : iconTrigger ? 42 : 38), 0);
      const desiredHeight = Math.min(400, 14 + (menuTitle ? 32 : 0) + (searchable ? 44 : 0) + groupHeadings * 28 + Math.max(38, optionsHeight));
      const next = getCardMenuPosition(anchor, {
        width: viewport?.width ?? document.documentElement.clientWidth,
        height: viewportHeight,
        offsetLeft: viewport?.offsetLeft ?? 0,
        offsetTop: viewportTop,
      }, { height: desiredHeight, ...(menuMinWidth && menuMinWidth > anchor.width ? { width: menuMinWidth } : {}) });
      setPosition((previous) => previous && previous.left === next.left && previous.top === next.top
        && previous.width === next.width && previous.maxHeight === next.maxHeight && previous.placement === next.placement
        ? previous : next);
    };
    const schedulePosition = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(reposition);
    };
    reposition();
    window.addEventListener('resize', schedulePosition);
    window.addEventListener('scroll', schedulePosition, true);
    window.visualViewport?.addEventListener('resize', schedulePosition);
    window.visualViewport?.addEventListener('scroll', schedulePosition);
    const observer = new ResizeObserver(schedulePosition);
    if (triggerRef.current) observer.observe(triggerRef.current);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', schedulePosition);
      window.removeEventListener('scroll', schedulePosition, true);
      window.visualViewport?.removeEventListener('resize', schedulePosition);
      window.visualViewport?.removeEventListener('scroll', schedulePosition);
    };
  }, [open, filtered, groupHeadings, menuTitle, searchable, portrait, compactPortrait, iconTrigger, menuMinWidth, closeMenu]);

  useLayoutEffect(() => {
    if (!open || !positioned) return;
    const target = searchable ? searchRef.current : listRef.current;
    if (!panelRef.current?.contains(document.activeElement)) target?.focus({ preventScroll: true });
  }, [open, positioned, searchable]);

  useLayoutEffect(() => {
    if (!open || !activeId) return;
    const list = listRef.current;
    const item = document.getElementById(activeId);
    if (!list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
    }
  }, [open, activeId, position?.maxHeight]);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!panelRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) closeMenu();
    };
    const anotherMenu = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) closeMenu();
    };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener(menuOpenedEvent, anotherMenu);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener(menuOpenedEvent, anotherMenu);
    };
  }, [open, id, closeMenu]);

  const runTypeahead = (key: string) => {
    const now = Date.now();
    const text = now - typeahead.current.at < 650 ? typeahead.current.text + key : key;
    typeahead.current = { text, at: now };
    const index = findCardSelectTypeahead(filtered, text, activeIndex);
    if (index >= 0) setActiveValue(filtered[index].value);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      // Restore the trigger first so the browser continues normal page tab order,
      // rather than tabbing from the portal at the end of document.body.
      closeMenu(true);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const index = nextCardSelectIndex(filtered, activeIndex, event.key === 'ArrowDown' ? 1 : -1);
      if (index >= 0) setActiveValue(filtered[index].value);
      return;
    }
    const editingSearch = event.target === searchRef.current;
    if ((event.key === 'Home' || event.key === 'End') && (!editingSearch || !query)) {
      event.preventDefault();
      const index = event.key === 'Home' ? nextCardSelectIndex(filtered, -1, 1) : nextCardSelectIndex(filtered, 0, -1);
      if (index >= 0) setActiveValue(filtered[index].value);
      return;
    }
    if (event.key === 'Enter' || (event.key === ' ' && !editingSearch)) {
      event.preventDefault();
      if (activeIndex >= 0) chooseOption(filtered[activeIndex]);
      return;
    }
    if (!editingSearch && event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      runTypeahead(event.key);
    }
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      openMenu(event.key === 'Home' ? 'first' : event.key === 'End' ? 'last' : undefined);
    } else if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      openMenu();
      if (searchable) {
        setQuery(event.key);
      } else {
        const index = findCardSelectTypeahead(options, event.key, options.findIndex((option) => option.value === value));
        if (index >= 0) setActiveValue(options[index].value);
        typeahead.current = { text: event.key, at: Date.now() };
      }
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${styles[variant]} ${triggerText ? styles.labelOnlyTrigger : ''} ${open ? styles.triggerOpen : ''}`}
        aria-label={triggerText ?? `${label}: ${selected?.label ?? placeholder}`}
        aria-describedby={iconDescription ? descriptionId : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={allDisabled}
        data-icon-selected={iconTrigger && selected?.iconSrc ? true : undefined}
        data-placeholder={selected ? undefined : true}
        title={triggerText ?? (iconTrigger ? `${label}: ${selected?.label ?? placeholder}` : selected?.label ?? label)}
        onClick={() => open ? closeMenu(true) : openMenu()}
        onKeyDown={onTriggerKeyDown}
      >
        {triggerText ? <>
          <span className={styles.triggerLabel}>{triggerText}</span>
          <ChevronDown aria-hidden="true" className={styles.triggerChevron} size={15} />
        </> : variant === 'color' ? (
          <Circle aria-hidden="true" className={`${styles.colorDot} ${selected?.color ? styles[selected.color] : styles.unknownColor}`} fill="currentColor" strokeWidth={0} />
        ) : (
          <>
            {leadingIcon}
            {selected?.iconSrc ? <Image className={styles.optionIcon} src={selected.iconSrc} alt="" width={triggerIconSize} height={triggerIconSize} unoptimized />
              : (selected && renderOptionIcon?.(selected)) ?? (iconTrigger ? fallbackIcon : null)}
            {portrait ? <span className={styles.optionCopy}>
              <span className={styles.triggerLabel}>{selectedLabel}</span>
              {selected?.description ? <span className={styles.description}>{selected.description}</span> : null}
            </span> : !iconTrigger ? <span className={styles.triggerLabel}>{selectedLabel}</span> : null}
            <OptionIcons icons={selected?.trailingIcons} />
            {portrait && selected?.meta ? <span className={styles.meta}>{selected.meta}</span> : null}
            <ChevronDown aria-hidden="true" className={styles.triggerChevron} size={portrait ? 17 : variant === 'box' ? 15 : 12} />
          </>
        )}
      </button>
      {iconDescription ? <span id={descriptionId} hidden>{iconDescription}</span> : null}
      {open ? createPortal(
        <div
          ref={panelRef}
          className={`${styles.menu} ${portrait ? styles.portraitMenu : ''} ${iconTrigger ? styles.iconMenu : ''} ${colorTrigger ? styles.colorMenu : ''} ${triggerText ? styles.labelOnlyMenu : ''} ${menuClassName ?? ''}`}
          data-card-select-menu={id}
          data-placement={position?.placement}
          style={position ? { left: position.left, top: position.top, width: position.width, maxHeight: position.maxHeight } : { visibility: 'hidden' }}
          onKeyDown={onMenuKeyDown}
        >
          {menuTitle ? <div id={titleId} className={styles.menuTitle}>{menuTitle}</div> : null}
          {searchable ? (
            <div className={styles.searchField}>
              <Search size={15} strokeWidth={1.8} aria-hidden="true" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  const result = filterCardSelectOptions(options, event.target.value);
                  const index = nextCardSelectIndex(result, -1, 1);
                  setActiveValue(result[index]?.value ?? '');
                }}
                aria-label={`${label} 검색`}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={activeId}
                autoComplete="off"
                placeholder="옵션 검색"
              />
            </div>
          ) : null}
          <div
            id={listId}
            ref={listRef}
            role="listbox"
            aria-label={menuTitle ? undefined : label}
            aria-labelledby={menuTitle ? titleId : undefined}
            aria-activedescendant={!searchable ? activeId : undefined}
            tabIndex={searchable ? undefined : -1}
            className={styles.optionList}
          >
            {filtered.map((option, index) => (
              <Fragment key={option.value}>
              {option.group && option.group !== filtered[index - 1]?.group ? <div className={styles.groupTitle} role="presentation">{option.group}</div> : null}
              <div
                id={`${listId}-option-${index}`}
                role="option"
                aria-label={iconTrigger || colorTrigger || renderOptionLabel ? option.label : undefined}
                title={iconTrigger || colorTrigger ? option.label : undefined}
                data-option-image={option.iconSrc ? true : undefined}
                aria-selected={option.value === value}
                aria-disabled={option.disabled || undefined}
                className={`${styles.option} ${option.value === value ? styles.selected : ''} ${index === activeIndex ? styles.highlighted : ''} ${option.disabled ? styles.disabled : ''}`}
                onPointerMove={(event) => { if (event.pointerType !== 'touch' && !option.disabled) setActiveValue(option.value); }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => chooseOption(option)}
              >
                {option.color ? <Circle aria-hidden="true" className={`${styles.colorDot} ${styles[option.color]}`} fill="currentColor" strokeWidth={0} /> : null}
                {option.iconSrc ? <Image className={styles.optionIcon} src={option.iconSrc} alt="" width={optionIconSize} height={optionIconSize} unoptimized />
                  : renderOptionIcon?.(option)}
                <span className={styles.optionCopy}>
                  <span className={styles.optionLabel}>{renderOptionLabel?.(option) ?? option.label}</span>
                  {option.description ? <span className={styles.description}>{option.description}</span> : null}
                </span>
                <OptionIcons icons={option.trailingIcons} />
                {option.meta ? <span className={styles.meta}>{option.meta}</span> : null}
                <span className={styles.checkSlot}>{option.value === value ? <Check size={15} strokeWidth={2.6} aria-hidden="true" /> : null}</span>
              </div>
              </Fragment>
            ))}
            {filtered.length === 0 ? <div className={styles.empty} role="status">일치하는 옵션 없음</div> : null}
          </div>
        </div>, portalContainer?.current ?? triggerRef.current?.closest('dialog') ?? document.body,
      ) : null}
    </>
  );
}
