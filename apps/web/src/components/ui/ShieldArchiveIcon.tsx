import React from 'react';

/** The in-game archive mark: a starred plate on two more. It takes the surrounding text colour, lighter towards the bottom plate. */
export function ShieldArchiveIcon({ className }: { className?: string; strokeWidth?: number; 'aria-hidden'?: 'true' }) {
  return <svg className={className} viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden="true" focusable="false">
    <path fillRule="evenodd" d="M12 2.25 23 8.9 12 15.55 1 8.9zM12 5.9l1.16 1.94 3.02.17-2.3 1.36.71 2.05L12 10.32l-2.59 1.1.71-2.05-2.3-1.36 3.02-.17z" />
    <path opacity=".72" d="m1 12.05 1.5-.9L12 16.9l9.5-5.75 1.5.9-11 6.65z" />
    <path opacity=".48" d="m1 15.25 1.5-.9L12 20.1l9.5-5.75 1.5.9-11 6.65z" />
  </svg>;
}
