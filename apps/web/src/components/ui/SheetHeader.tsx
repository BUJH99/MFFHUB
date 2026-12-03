import type { ReactNode, Ref } from 'react';
import styles from './SheetHeader.module.css';

export type SheetHeaderSwitcher<Value extends string> = {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  activeButtonRef?: Ref<HTMLButtonElement>;
  disabled?: boolean;
  inlineOnSmallScreens?: boolean;
  testIdPrefix?: string;
};

type SheetHeaderProps<Value extends string, CenterValue extends string, LeadingValue extends string> = {
  title: string;
  metadata?: ReactNode;
  leadingAction?: ReactNode;
  leadingSwitcher?: SheetHeaderSwitcher<LeadingValue>;
  trailingText?: string;
  switcher?: SheetHeaderSwitcher<Value>;
  centerSwitcher?: SheetHeaderSwitcher<CenterValue>;
};

function HeaderSwitcher<Value extends string>({ switcher, leading = false }: { switcher: SheetHeaderSwitcher<Value>; leading?: boolean }) {
  return (
    <div className={`${styles.switcher} ${leading ? styles.leadingSwitcher : ''}`} role="group" aria-label={switcher.label} data-inline={switcher.inlineOnSmallScreens || undefined}>
      {switcher.options.map(({ value, label }) => (
        <button key={value} type="button" ref={switcher.value === value ? switcher.activeButtonRef : undefined}
          data-testid={switcher.testIdPrefix ? `${switcher.testIdPrefix}-${value}` : undefined}
          aria-pressed={switcher.value === value} disabled={switcher.disabled} onClick={() => switcher.onChange(value)}>{label}</button>
      ))}
    </div>
  );
}

export function SheetHeader<Value extends string, CenterValue extends string, LeadingValue extends string>({ title, metadata, leadingAction, leadingSwitcher, trailingText, switcher, centerSwitcher }: SheetHeaderProps<Value, CenterValue, LeadingValue>) {
  return (
    <header className={styles.header} data-leading-switcher={leadingSwitcher ? 'true' : undefined}>
      <div className={styles.heading}>
        <h2 className={centerSwitcher ? 'sr-only' : undefined}>{title}</h2>
        {centerSwitcher ? <HeaderSwitcher switcher={centerSwitcher} /> : null}
      </div>
      <div className={styles.leading}>
        {metadata != null ? <span className={styles.metadata}>{metadata}</span> : null}
        {leadingSwitcher ? <HeaderSwitcher switcher={leadingSwitcher} leading /> : null}
        {leadingAction ? <div className={styles.leadingAction}>{leadingAction}</div> : null}
      </div>
      {switcher ? <HeaderSwitcher switcher={switcher} /> : trailingText ? <span className={styles.trailing}>{trailingText}</span> : null}
    </header>
  );
}
