import { toBlob } from 'html-to-image';

const tableStyles = [
  'display', 'position', 'inset', 'box-sizing', 'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height',
  'grid-template-columns', 'grid-template-rows', 'grid-auto-flow', 'grid-column', 'grid-row', 'gap',
  'flex-direction', 'flex-wrap', 'flex-shrink', 'align-items', 'align-content', 'align-self', 'justify-items', 'justify-content', 'justify-self',
  'padding', 'margin', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius',
  'border-collapse', 'border-spacing', 'table-layout', 'vertical-align', 'outline', 'box-shadow',
  'background-color', 'color', 'opacity', 'appearance', 'object-fit', 'object-position', 'overflow',
  'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height', 'text-align',
  'white-space', 'overflow-wrap', '-webkit-box-orient', '-webkit-line-clamp',
];

export async function renderAllianceBattleImage(sheet: HTMLElement) {
  await document.fonts.ready;
  const image = await toBlob(sheet, {
    width: sheet.scrollWidth,
    height: sheet.scrollHeight,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    includeStyleProperties: tableStyles,
    preferredFontFormat: 'woff2',
  });
  if (!image) throw new Error('PNG 파일을 만들지 못했습니다.');
  return image;
}
