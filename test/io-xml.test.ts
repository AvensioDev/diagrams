/// <reference types="node" />
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { DiagramIO } from '../src/io'

const io = new DiagramIO()

describe('GraphML', () => {
  it('accepts Java topology-only graphs and assigns IDs to parallel edges', async () => {
    const { graph } = await io.read(`<graphml xmlns="http://graphml.graphdrawing.org/xmlns">
      <graph id="G" edgedefault="directed">
        <node id="a"/><node id="b"/><edge source="a" target="b"/><edge source="a" target="b"/>
      </graph></graphml>`)
    expect([...graph.vertices].map(v => v.title)).toEqual(['a', 'b'])
    expect([...graph.edges].map(e => e.uuid)).toEqual(['e1', 'e2'])
  })

  it('resolves namespaced keys by name, applies defaults and reads per-edge overrides and ports', async () => {
    const file = `<!-- <mxfile/> --><g:graphml xmlns:g="http://graphml.graphdrawing.org/xmlns">
      <g:key id="k7" for="node" attr.name="label"><g:default>Review</g:default></g:key>
      <g:key id="k8" for="edge" attr.name="weight" attr.type="double"><g:default>2.5</g:default></g:key>
      <g:graph edgedefault="undirected">
        <g:edge source="a" target="b" directed="1" sourceport="result" targetport="left"/>
        <g:node id="a"><g:data key="k7"><![CDATA[<Hello> & world]]></g:data></g:node>
        <g:node id="b"/>
      </g:graph>
      <g:graph edgedefault="directed"><g:node id="next"/></g:graph>
    </g:graphml>`
    const { graph, warnings } = await io.read(file)
    expect([...graph.vertices].map(v => v.title)).toEqual(['<Hello> & world', 'Review'])
    expect([...graph.edges][0]).toMatchObject({ weight: 2.5, directed: true, data: { diagramPorts: { from: 'result', to: 'left' } } })
    expect(warnings.join()).toContain('1 of 2')
    const second = await io.read(file, { page: 1 })
    expect([...second.graph.vertices].map(v => v.uuid)).toEqual(['next'])
    await expect(io.read(file, { page: 2 })).rejects.toThrow(/page/)
  })

  it('reads yEd graphics without relying on fixed key IDs or a particular namespace prefix', async () => {
    const file = `<graphml xmlns:y2="http://www.yworks.com/xml/graphml">
      <key id="different" for="node" yfiles.type="nodegraphics"/>
      <graph id="Diagram" edgedefault="undirected">
        <node id="a"><data key="different"><y2:ShapeNode>
          <y2:Geometry x="-7" y="46.4" width="108.5" height="70"/>
          <y2:NodeLabel>Tea &amp; coffee</y2:NodeLabel></y2:ShapeNode></data></node>
        <node id="b"/>
        <edge source="a" target="b" directed="true"><data key="d9">
          <y2:PolyLineEdge><y2:EdgeLabel>Later</y2:EdgeLabel></y2:PolyLineEdge></data></edge>
      </graph></graphml>`
    const { graph, layout, format } = await io.read(file)
    const [a] = graph.vertices
    expect(format.id).toBe('yworks')
    expect(a).toMatchObject({ title: 'Tea & coffee', point: { x: -7, y: 46.4 } })
    expect(layout(a)).toEqual({ width: 108.5, height: 70 })
    expect([...graph.edges][0]).toMatchObject({ title: 'Later', directed: true })
  })

  it.each([
    ['<!DOCTYPE graphml [<!ENTITY file SYSTEM "file:///unused">]><graphml/>', /document types/],
    ['<graphml><graph edgedefault="directed"></graphml>', /close tag/],
    ['<graphml><graph edgedefault="directed"><node id="a"/><node id="a"/></graph></graphml>', /duplicate/i],
    ['<graphml><graph edgedefault="directed"><edge source="a" target="b"/></graph></graphml>', /endpoint/],
    ['<graphml><graph edgedefault="directed"><node id="a"><graph/></node></graph></graphml>', /nested/i],
    ['<graphml><graph edgedefault="directed"><hyperedge/></graph></graphml>', /hyperedge/],
    ['<graphml><graph edgedefault="directed"><node id="a"><data key="x">NaN</data></node></graph></graphml>', /number/],
    ['<graphml>' + '<g>'.repeat(128), /structure/],
  ] as const)('rejects invalid or unsupported input %#', async (file, message) => {
    await expect(io.read(file)).rejects.toThrow(message)
  })
})

const model = `<mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="a" vertex="1" parent="1" value="Tea &amp;amp; coffee&lt;br&gt;for two" style="html=1;">
    <mxGeometry x="1.5" y="-2" width="180" height="82" as="geometry"/>
  </mxCell>
  <UserObject id="b" label="Juni – März"><mxCell vertex="1" parent="1"><mxGeometry y="170"/></mxCell></UserObject>
  <mxCell id="c" edge="1" parent="1" source="a" target="b" style="endArrow=none;startArrow=classic;"/>
  <mxCell id="d" vertex="1" parent="c" value="1 day later" style="edgeLabel;html=0;"/>
</root></mxGraphModel>`

function compressed(text: string) {
  return deflateRawSync(encodeURIComponent(text)).toString('base64')
}

describe('draw.io', () => {
  it.each([model, `<diagram>${model}</diagram>`, `<mxfile><diagram>${compressed(model)}</diagram></mxfile>`])(
    'reads raw models, page wrappers and compressed pages %#', async text => {
      const { graph, layout } = await io.read(text)
      expect(graph.vertices.size).toBe(2)
      const [a, b] = graph.vertices
      expect(a.title).toBe('Tea & coffee\nfor two')
      expect(b.title).toBe('Juni – März')
      expect(a.point).toMatchObject({ x: 1.5, y: -2 })
      expect(layout(a)).toEqual({ width: 180, height: 82 })
      expect([...graph.edges][0]).toMatchObject({ from: b, to: a, title: '1 day later', directed: true })
    })

  it('inflates only the chosen page and resolves relative coordinates without HTML rendering', async () => {
    const source = `<mxfile><diagram>bad data</diagram><diagram id="p2" name="Group">
      <mxGraphModel><root>
        <mxCell id="g" vertex="1"><mxGeometry x="50" y="40" width="240" height="100"/></mxCell>
        <mxCell id="c" vertex="1" parent="g" style="html=1;" value="&lt;img src=x&gt;child&lt;div&gt;two&lt;/div&gt;">
          <mxGeometry x="0.5" y="0.5" relative="1"><mxPoint as="offset" x="-4" y="2"/></mxGeometry>
        </mxCell>
      </root></mxGraphModel>
    </diagram></mxfile>`
    const { graph, warnings } = await io.read(source, { page: 1 })
    expect(graph.title).toBe('Group')
    expect([...graph.vertices][1]).toMatchObject({ title: 'child\ntwo', point: { x: 166, y: 92 } })
    expect(warnings.join()).toMatch(/2 of 2.*flattened/)
    await expect(io.read(source)).rejects.toThrow()
  })

  it('bounds the decompressed XML and rejects broken or cyclic cells', async () => {
    await expect(io.read(`<diagram>${compressed('a'.repeat(8 * 1024 * 1024 + 1))}</diagram>`)).rejects.toThrow(/8 MiB/)
    await expect(io.read(model.replace('source="a"', 'source="bad"'))).rejects.toThrow(/endpoint/)
    await expect(io.read(model.replace('id="1"', 'id="0"'))).rejects.toThrow(/duplicate/i)
    await expect(io.read(model.replace('vertex="1" parent="1"', 'vertex="1" parent="a"'))).rejects.toThrow(/cyclic/i)
  })
})
