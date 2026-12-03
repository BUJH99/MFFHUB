import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';
import { expect, it } from 'vitest';
import config from '../../postcss.config.mjs';

it('generates the web app layout utilities from the monorepo root', async () => {
  const stylesheet = fileURLToPath(new URL('./globals.css', import.meta.url));
  const { root } = await postcss([tailwindcss(config.plugins.tailwindcss), autoprefixer(config.plugins.autoprefixer)])
    .process(readFileSync(stylesheet, 'utf8'), { from: stylesheet });

  function declarations(selector) {
    const properties = {};
    root.walkRules(selector, (rule) => {
      rule.walkDecls((declaration) => {
        properties[declaration.prop] = declaration.value;
      });
    });
    return properties;
  }

  expect(declarations('.flex')).toMatchObject({ display: 'flex' });
  expect(declarations('.gap-3')).toMatchObject({ gap: '0.75rem' });
  expect(declarations('.grid')).toMatchObject({ display: 'grid' });
  expect(declarations('.min-h-10')).toMatchObject({ 'min-height': '2.5rem' });
  expect(declarations('.overflow-x-auto')).toMatchObject({ 'overflow-x': 'auto' });
});
