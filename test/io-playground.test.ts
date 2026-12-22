// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { showExchange } from '../examples/exchange'

it('edits, previews and reimports a file and retains the old canvas on errors', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const demo = showExchange(host)
  try {
    const source = host.querySelector('textarea')!
    const format = host.querySelector('select')!
    const status = host.querySelector('output')!
    const click = (action: string) => host.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!.click()
    await vi.waitFor(() => expect(host.querySelectorAll('[data-vertex]')).toHaveLength(6))
    expect(format.value).toBe('svg')
    expect(host.querySelector<HTMLInputElement>('#exchange-file')!.accept.split(',')).toContain('.svg')
    source.value = `<graphml><graph edgedefault="directed">
      <node id="a"><data key="x">0</data><data key="y">0</data></node>
      <node id="b"><data key="x">0</data><data key="y">0</data></node>
      <edge source="a" target="b"/></graph></graphml>`
    click('read')
    await vi.waitFor(() => expect(host.querySelectorAll('[data-vertex]')).toHaveLength(2))
    const [a, b] = host.querySelectorAll<SVGGElement>('[data-vertex]')
    expect(a.getAttribute('aria-label')).toBe('a')
    const position = (node: SVGGElement) => ['x', 'y'].map(axis => node.querySelector('.av-card')!.getAttribute(axis))
    expect(position(a)).not.toEqual(position(b))
    a.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    const field = host.querySelector<HTMLElement>('[role=textbox]')!
    field.textContent = 'Local title'
    field.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
    const savedPosition = position(a)
    click('write')
    await vi.waitFor(() => expect(source.value).toMatch(/^<svg /))
    expect(source.value).toContain('Local title')
    click('read')
    await vi.waitFor(() => expect(status.value).toContain('Opened SVG'))
    const reopened = host.querySelector<SVGGElement>('[data-vertex="a"]')!
    expect(reopened).not.toBe(a)
    expect(position(reopened)).toEqual(savedPosition)
    expect(reopened.getAttribute('aria-label')).toBe('Local title')
    source.value = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M 0 0 L 1 1"/></svg>'
    click('read')
    await vi.waitFor(() => expect(status.value).toContain('editable SVG'))
    expect(host.querySelector('[data-vertex="a"]')).toBe(reopened)
    format.value = 'drawio'
    click('write')
    await vi.waitFor(() => expect(source.value).toContain('Local title'))
    click('read')
    await vi.waitFor(() => expect(status.value).toContain('Opened draw.io'))
    expect(host.querySelectorAll('svg.av-diagram')).toHaveLength(1)
    const previous = host.querySelector('svg')
    source.value = '<mxfile/>'
    click('read')
    await vi.waitFor(() => expect(status.classList.contains('exchange-error')).toBe(true))
    expect(host.querySelector('svg')).toBe(previous)
    expect(source.value).toBe('<mxfile/>')
  } finally {
    demo.dispose()
    expect(host.childElementCount).toBe(0)
    host.remove()
  }
})
