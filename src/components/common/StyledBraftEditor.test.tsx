import React from 'react'
import ReactDOM from 'react-dom'
import { act } from 'react-dom/test-utils'
import { BraftContent } from './StyledBraftEditor'

const mount = (content: string) => {
  const container = document.createElement('div')
  act(() => {
    ReactDOM.render(<BraftContent>{content}</BraftContent>, container)
  })
  return container
}

const embedState = (html: string) =>
  JSON.stringify({
    blocks: [
      {
        key: 'a1',
        text: '前言',
        type: 'unstyled',
        depth: 0,
        inlineStyleRanges: [{ offset: 0, length: 2, style: 'BOLD' }],
        entityRanges: [],
        data: {},
      },
      {
        key: 'a2',
        text: ' ',
        type: 'atomic',
        depth: 0,
        inlineStyleRanges: [],
        entityRanges: [{ offset: 0, length: 1, key: 0 }],
        data: {},
      },
    ],
    entityMap: { '0': { type: 'EMBED', mutability: 'IMMUTABLE', data: { url: html } } },
  })

describe('BraftContent', () => {
  test('直接寫入的 HTML 字串：事件屬性與 script 不會進到頁面', () => {
    const container = mount('<p>作業</p><img src="x" onerror="window.__ran = 1"><script>window.__ran = 2</script>')
    const output = container.querySelector('.braft-output-content')

    expect(output?.querySelector('script')).toBeNull()
    expect(output?.querySelector('img')?.hasAttribute('onerror')).toBe(false)
    expect(output?.textContent).toContain('作業')
    expect((window as unknown as { __ran?: number }).__ran).toBeUndefined()
  })

  test('編輯器存的內容（raw state）：文字樣式與 https 嵌入框照常顯示', () => {
    const container = mount(
      embedState(
        '<iframe src="https://www.youtube.com/embed/abc123" width="100%" height="250" frameborder="0" scrolling="no"></iframe>',
      ),
    )
    const frame = container.querySelector('iframe')

    expect(container.querySelector('strong')?.textContent).toBe('前言')
    expect(frame?.getAttribute('src')).toBe('https://www.youtube.com/embed/abc123')
    expect(frame?.getAttribute('width')).toBe('100%')
    expect(frame?.getAttribute('scrolling')).toBe('no')
  })

  test('編輯器存的內容裡夾帶的事件屬性與 javascript: 嵌入框被拿掉', () => {
    const container = mount(
      embedState('<iframe src="javascript:alert(1)" onload="alert(1)"></iframe><img src=x onerror=alert(1)>'),
    )

    expect(container.querySelector('iframe')?.getAttribute('src') || '').toBe('')
    expect(container.innerHTML).not.toMatch(/onload|onerror|javascript:/i)
  })
})
