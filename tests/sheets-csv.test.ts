import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import { transformSync } from 'esbuild'
import {workspaceText} from '../apps/web/app/workspace-copy'
import {language} from '../apps/web/app/polish-copy'
import {gridLocale} from '../sheets/grid-locale.js'

type Cell = { v?: string }
type Sheet = { cellData?: Record<number, Record<number, Cell>> }
type Workbook = { sheetOrder: string[]; sheets: Record<string, Sheet> }
type Element = {
  onclick?: () => Promise<void>
  onchange?: () => Promise<void>
  files?: File[]
  textContent?: string
  options?: unknown[]
  setAttribute(name:string,value:string): void
  replaceChildren(): void
}

test('Sheets CSV preserves Hindi, quoted fields, line breaks and a final empty cell', async () => {
  const expected = [
    ['नमस्ते', 'दिल्ली, भारत', 'उसने "हाँ" कहा', 'पहली पंक्ति\nदूसरी पंक्ति', 'आरंभ'],
    ['हिन्दी', 'सादा पाठ', 'दूसरा', 'अंतिम पंक्ति', ''],
  ]
  const workbook: Workbook = {
    sheetOrder: ['fixture'],
    sheets: {
      fixture: {
        cellData: Object.fromEntries(expected.map((row, r) => [
          r, Object.fromEntries(row.map((v, c) => [c, { v }])),
        ])),
      },
    },
  }
  const elements = new Map<string, Element>()
  function element(id: string): Element {
    if (!elements.has(id)) elements.set(id, { options:[], setAttribute() {}, replaceChildren() {} })
    return elements.get(id)!
  }

  // Exercise the editor's real handlers and real Papa Parse; only the
  // workbook widget, DOM and API are stubbed so the fixture needs no server.
  let opened: Workbook | undefined
  let download: Blob | undefined
  let clicked = false
  const editor = new URL('../sheets/editor.js', import.meta.url)
  const sheetsRequire = createRequire(editor)
  const deps = new Map<string, unknown>([
    ['../apps/web/app/workspace-copy',{workspaceText}],
    ['../apps/web/app/polish-copy',{language}],
    ['./grid-locale',{gridLocale}],
    ['@univerjs/core',{LOCALE_META:{}}],
    ['papaparse', sheetsRequire('papaparse')],
    ['@univerjs/presets', {
      LocaleType: { EN_US: 'en-US' },
      createUniver: () => ({
        univerAPI: {
          disposeUnit() {},
          loadLocales() {},
          setLocale() {},
          createWorkbook(snapshot: Workbook) {
            opened = snapshot
            return {
              getId: () => 'fixture',
              save: () => workbook,
              getActiveSheet: () => ({ getSheetId: () => 'fixture' }),
            }
          },
        },
      }),
    }],
    ['@univerjs/preset-sheets-core', { UniverSheetsCorePreset() {} }],
    ['@univerjs/preset-sheets-core/locales/en-US', {}],
    ['@univerjs/preset-sheets-core/lib/index.css', {}],
    ['exceljs', {}],
    ['chart.js/auto', {}],
  ])
  const js = transformSync(readFileSync(editor, 'utf8'), { format: 'cjs' }).code
  vm.runInNewContext(js, {
    require(name: string) {
      assert.ok(deps.has(name), 'unexpected editor dependency: ' + name)
      return deps.get(name)
    },
    document: {
      documentElement:{lang:"en"},
      getElementById: element,
      createElement(tag: string) {
        assert.equal(tag, 'a')
        return { click() { clicked = true } }
      },
    },
    URL: {
      createObjectURL(blob: Blob) { download = blob; return 'blob:fixture' },
      revokeObjectURL() {},
    },
    Blob, crypto, URLSearchParams, location: {search:"",origin:"https://fixture.example"}, window: {addEventListener() {}}, Option: class {},
    confirm: () => true,
    fetch: async (url: string, options: { method: string }) => {
      assert.equal(url, '/api/sheets')
      assert.equal(options.method, 'GET')
      return new Response('[]')
    },
    setTimeout(callback: () => void) { callback() },
  })
  await new Promise<void>(resolve => setImmediate(resolve))

  await element('csv').onclick!()
  assert.ok(clicked && download, 'CSV export should create a download')
  const csv = await download.text()
  assert.ok(csv.endsWith(','), 'CSV should keep the final empty field')

  element('upload').files = [new File([csv], 'roundtrip.csv', { type: 'text/csv' })]
  await element('upload').onchange!()
  assert.equal(opened?.sheetOrder?.length, 1, 'reimport should open one sheet')
  const imported = opened!.sheets[opened!.sheetOrder[0]]
  const actual = expected.map((row, r) => row.map((_, c) => imported.cellData?.[r]?.[c]?.v ?? ''))
  assert.deepEqual(actual, expected, 'logical cells after export and reimport')
})
