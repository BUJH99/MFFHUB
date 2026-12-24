export type CardSelectOption = {
  value: string;
  label: string;
  meta?: string;
  description?: string;
  /** Heading shown above the first option of each run with the same group. */
  group?: string;
  color?: 'blue' | 'red' | 'green';
  iconSrc?: string;
  trailingIcons?: ReadonlyArray<{ src: string; label: string }>;
  disabled?: boolean;
};

export type CardMenuAnchor = { left: number; right: number; top: number; bottom: number; width: number };
export type CardMenuPosition = { left: number; top: number; width: number; maxHeight: number; placement: 'top' | 'bottom' };

export function filterCardSelectOptions(options: CardSelectOption[], query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  return normalized
    ? options.filter((option) => `${option.label} ${option.description ?? ''} ${option.meta ?? ''}`.toLocaleLowerCase().includes(normalized))
    : options;
}

export function nextCardSelectIndex(options: CardSelectOption[], current: number, direction: 1 | -1) {
  if (!options.length) return -1;
  for (let step = 1; step <= options.length; step += 1) {
    const index = ((current + direction * step) % options.length + options.length) % options.length;
    if (!options[index].disabled) return index;
  }
  return -1;
}

export function findCardSelectTypeahead(options: CardSelectOption[], text: string, current: number) {
  const normalized = text.toLocaleLowerCase();
  if (!normalized) return -1;
  // Repeated letters cycle through matching options instead of searching "aaa".
  const query = [...normalized].every((character) => character === normalized[0]) ? normalized[0] : normalized;
  const start = query.length === 1 ? current + 1 : Math.max(0, current);
  for (let offset = 0; offset < options.length; offset += 1) {
    const index = (start + offset) % options.length;
    if (!options[index].disabled && options[index].label.toLocaleLowerCase().startsWith(query)) return index;
  }
  return -1;
}

export function getAnchoredMenuHorizontalPosition(
  anchor: Pick<CardMenuAnchor, 'left' | 'width'>,
  viewport: { width: number; offsetLeft?: number },
  desiredWidth = anchor.width,
  margin = 0,
) {
  const viewportLeft = viewport.offsetLeft ?? 0;
  const viewportRight = viewportLeft + viewport.width;
  const width = Math.max(0, Math.min(desiredWidth, viewport.width - margin * 2));
  const left = Math.max(viewportLeft + margin, Math.min(anchor.left, viewportRight - margin - width));
  return { left, width };
}

export function getCardMenuPosition(
  anchor: CardMenuAnchor,
  viewport: { width: number; height: number; offsetLeft?: number; offsetTop?: number },
  desired: { width?: number; height: number },
): CardMenuPosition {
  const margin = 8;
  const gap = 6;
  const viewportTop = viewport.offsetTop ?? 0;
  const viewportBottom = viewportTop + viewport.height;
  const { left, width } = getAnchoredMenuHorizontalPosition(anchor, viewport, desired.width, desired.width === undefined ? 0 : margin);
  const below = Math.max(0, viewportBottom - anchor.bottom - gap - margin);
  const above = Math.max(0, anchor.top - viewportTop - gap - margin);
  const placement = below >= desired.height || below >= above ? 'bottom' : 'top';
  const availableHeight = placement === 'bottom' ? below : above;
  const maxHeight = Math.min(desired.height, availableHeight, Math.max(0, viewport.height - margin * 2));
  const top = placement === 'bottom'
    ? anchor.bottom + gap
    : anchor.top - gap - maxHeight;
  return {
    left,
    top: Math.max(viewportTop + margin, Math.min(top, viewportBottom - margin - maxHeight)),
    width,
    maxHeight,
    placement,
  };
}
