import { decodeHTML } from 'entities'

/** Extract plain labels. Do not mount imported HTML, even in a detached DOM. */
export function plainLabel(value: string) {
  let text = '', offset = 0
  for (const tag of value.matchAll(/<\/?([a-z][\w:-]*)\b[^<>]*>/gi)) {
    text += value.slice(offset, tag.index)
    offset = tag.index + tag[0].length
    const block = /^(p|div|tr)$/i.test(tag[1])
    if (/^br$/i.test(tag[1]) || (block && text && !text.endsWith('\n'))) text += '\n'
  }
  text += value.slice(offset)
  return decodeHTML(text.replace(/\n$/, '')).replaceAll('\u00a0', ' ')
}
