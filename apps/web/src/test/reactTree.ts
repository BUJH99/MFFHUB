import { isValidElement, type ReactElement } from 'react';

export function elementTree(node: unknown): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elementTree);
  return isValidElement<Record<string, unknown>>(node) ? [node, ...elementTree(node.props.children)] : [];
}

export function textContent(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join('');
  return isValidElement<Record<string, unknown>>(node) ? textContent(node.props.children) : '';
}
