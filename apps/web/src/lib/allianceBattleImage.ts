import { toBlob } from 'html-to-image';

const captureStyles = [
  'display', 'position', 'z-index', 'inset', 'top', 'right', 'bottom', 'left', 'box-sizing', 'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height',
  'grid-template-columns', 'grid-template-rows', 'grid-auto-flow', 'grid-column', 'grid-row', 'gap', 'row-gap', 'column-gap',
  'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'justify-content', 'align-items', 'align-content', 'align-self', 'justify-items', 'justify-self',
  'padding', 'margin', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius',
  'border-collapse', 'border-spacing', 'table-layout', 'vertical-align', 'outline', 'box-shadow',
  'background-color', 'color', 'opacity', 'appearance', 'object-fit', 'object-position', 'overflow',
  'font-family', 'font-size', 'font-style', 'font-weight', 'font-variant-numeric', 'letter-spacing', 'line-height', 'text-align', 'text-transform',
  'list-style', 'text-overflow', 'white-space', 'overflow-wrap', 'word-break', '-webkit-box-orient', '-webkit-line-clamp',
];

export async function renderAllianceBattleImage(sheet: HTMLElement) {
  await document.fonts.ready;
  const image = await toBlob(sheet, {
    width: sheet.scrollWidth,
    height: sheet.scrollHeight,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    includeStyleProperties: captureStyles,
    preferredFontFormat: 'woff2',
  });
  if (!image) throw new Error('PNG 파일 생성 실패');
  return image;
}
