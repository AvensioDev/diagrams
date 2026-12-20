// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram, GraphNavigator, type GraphHit, type DiagramNavigation } from '../src'

function hit(id: string): GraphHit {
  return { target: { graphId: id, revision: 'r' }, graphLabel: id, label: '<b>hidden</b>' }
}

it('restores host state, forks on a new jump and never keeps a failed or cancelled visit', async () => {
  let current = hit('a')
  let pending: () => void = () => {}
  const router = new GraphNavigator(async (next, state) => {
    if (next.target.graphId === 'error') throw Error('stale')
    if (next.target.graphId === 'wait') return new Promise<void>(r => { pending = r })
    if (next.target.graphId === 'a') expect(state).toEqual({ filter: 'mine' })
    current = next
  })
  const nav = { navigator: router, current: () => current, capture: () => ({ filter: 'mine' }) }
  const events: string[] = []
  router.subscribe(e => events.push(e.type))
  await router.open(nav, hit('b'))
  await router.open(nav, 0)
  await expect(router.open(nav, hit('error'))).rejects.toThrow('stale')
  expect(router.index).toBe(0)
  await router.open(nav, hit('c'))
  expect(router.history).toEqual([hit('a'), hit('c')])
  const jump = router.open(nav, hit('wait'))
  router.reset()
  pending()
  await jump
  expect(router.history).toEqual([])
  expect(events).toEqual(['start', 'open', 'start', 'restore', 'start', 'error', 'start', 'open', 'start', 'reset'])
})

it('searches beyond the slice, aborts stale requests and offers linked targets without selecting the card', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const d = new Diagram(host)
  d.addNode({ title: 'Source' })
  d.render()
  const resolve = vi.fn()
  const page = { items: [hit('b')], offset: 0, total: 1 }
  const search = vi.fn<NonNullable<DiagramNavigation['search']>>().mockResolvedValue(page)
  d.mountControls({ navigation: {
    navigator: new GraphNavigator(resolve), current: () => hit('a'), search,
    links: async () => page, hasLinks: () => true,
  } })
  host.querySelector<HTMLElement>('[data-control=search]')!.click()
  const field = host.querySelector('select')!
  field.value = 'linked'
  field.dispatchEvent(new Event('change'))
  const input = host.querySelector('input')!
  input.value = 'outside'
  input.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(host.querySelector('.av-match')!.textContent).toContain('<b>hidden</b>'))
  expect(search.mock.calls[0].slice(0, 3)).toEqual(['outside', 'linked', 0])
  host.querySelector<HTMLElement>('.av-match')!.click()
  expect(search.mock.calls[0][3].aborted).toBe(true)
  expect(resolve).toHaveBeenCalledOnce()
  await Promise.resolve()
  host.querySelector('.av-graph-link')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await Promise.resolve()
  host.querySelector<HTMLButtonElement>('.av-graph-links button')!.click()
  expect(resolve).toHaveBeenCalledTimes(2)
  expect(d.selectedVertices.size).toBe(0)
  d.dispose()
  host.remove()
})

it('carries exact camera state between mounts and accepts declarative references', async () => {
  const host = document.createElement('div')
  const d = new Diagram(host)
  d.addNode({ title: 'Linked' })
  d.render()
  d.viewport.setViewBox({ minX: 0.123456789, minY: 0, width: 820.555555555, height: 300 }, 3)
  const camera = d.viewport.snapshot()
  const orbit = d.enableOrbit()
  orbit.rotate(0.35, -0.07)
  const pose = orbit.pose()
  orbit.reset()
  orbit.restorePose(pose)
  expect(orbit.pose()).toEqual(pose)
  d.dispose()
  const scene = new Diagram(host)
  const id = scene.addNode({ title: 'Linked' }).uuid!
  scene.render()
  scene.viewport.restore(camera)
  expect(scene.svg.getAttribute('viewBox')).toEqual(camera.raw)
  expect(scene.viewport.zoomCount).toBe(3)
  scene.mountControls({ navigation: {
    navigator: new GraphNavigator(() => {}), current: () => hit('a'),
    references: new Map([[id, [hit('b'), hit('c')]]]),
  } })
  host.querySelector('.av-graph-link')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  expect(host.querySelectorAll('.av-graph-links button')).toHaveLength(2)
  scene.dispose()
})
