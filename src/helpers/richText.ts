import { escapeAttrValue, FilterXSS, getDefaultCSSWhiteList, getDefaultWhiteList, safeAttrValue } from 'xss'

// 富文字顯示前的過濾。
// BraftContent 用 dangerouslySetInnerHTML 顯示內容，而評價、問題、回覆、作業這些欄位會員可以直接經 GraphQL 寫入任意字串，
// 不過濾的話，`<img src=x onerror=...>` 這類內容會在每一位讀者的瀏覽器裡執行。
// 作法是白名單：只留排版用得到的標籤、屬性與樣式，其餘標籤拿掉（保留裡面的文字），script／style 連內容一起拿掉。

/** 所有標籤都可以帶的屬性（Braft 的對齊、顏色、媒體區塊都靠 class 與 style） */
const COMMON_ATTRIBUTES = ['class', 'style', 'title', 'dir', 'lang']

/** 在 xss 預設白名單之外另外放行的標籤，或要補上的屬性 */
const EXTRA_TAGS: Record<string, string[]> = {
  a: ['target', 'href', 'title', 'rel'],
  img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
  // 嵌入影片、表單等（Braft 的 embed 區塊）；srcdoc、sandbox 等不放行，src 另外限制為 https
  iframe: [
    'src',
    'width',
    'height',
    'frameborder',
    'allow',
    'allowfullscreen',
    'scrolling',
    'loading',
    'referrerpolicy',
  ],
  source: ['src', 'type'],
  ol: ['start', 'type', 'reversed'],
  li: ['value'],
  td: ['width', 'rowspan', 'colspan', 'align', 'valign'],
  th: ['width', 'rowspan', 'colspan', 'align', 'valign', 'scope'],
  table: ['width', 'border', 'align', 'valign', 'cellpadding', 'cellspacing'],
  font: ['color', 'size', 'face'],
}

/** 預設沒開、但排版會用到的樣式；position、z-index、opacity 等可以拿來蓋版面的屬性維持不放行 */
const EXTRA_STYLES = [
  'line-height',
  'float',
  'vertical-align',
  'white-space',
  'table-layout',
  'object-fit',
  'overflow-wrap',
  'word-wrap',
  'text-justify',
]

const buildWhiteList = () => {
  const whiteList: Record<string, string[]> = {}
  Object.entries({ ...getDefaultWhiteList(), ...EXTRA_TAGS }).forEach(([tag, attributes]) => {
    whiteList[tag] = Array.from(new Set([...(attributes || []), ...COMMON_ATTRIBUTES]))
  })
  return whiteList
}

const buildStyleWhiteList = () => {
  const whiteList: Record<string, boolean> = { ...(getDefaultCSSWhiteList() as Record<string, boolean>) }
  EXTRA_STYLES.forEach(property => {
    whiteList[property] = true
  })
  return whiteList
}

/** https 的完整網址，或協定相對網址（//host/…，在 https 頁面上等同 https；舊的嵌入碼常這樣寫） */
const HTTPS_URL = /^(https:)?\/\/[^/\\]/i

const richTextFilter = new FilterXSS({
  whiteList: buildWhiteList(),
  css: { whiteList: buildStyleWhiteList() },
  // 不在白名單的標籤整個拿掉（裡面的文字留著），不要把原始標籤當文字顯示出來
  stripIgnoreTag: true,
  // 這幾種連內容一起拿掉
  stripIgnoreTagBody: ['script', 'style', 'noscript', 'template', 'textarea', 'title', 'xmp'],
  allowCommentTag: false,
  // data-* 只是資料，放行（Braft 與自訂樣式會用到）；其餘不在白名單的屬性（on* 事件、srcdoc、formaction…）一律丟掉
  onIgnoreTagAttr: (_tag, name, value) =>
    /^data-[a-z0-9_-]+$/i.test(name) ? `${name}="${escapeAttrValue(value)}"` : undefined,
  safeAttrValue: (tag, name, value, cssFilter) => {
    // 預設規則：href／src 只收 http(s)、mailto、tel、data:image、相對路徑與錨點；style 走樣式白名單
    const safeValue = safeAttrValue(tag, name, value, cssFilter)
    // 嵌入框只收 https（或協定相對）的完整網址：不收站內相對路徑、http、data:
    if (tag === 'iframe' && name === 'src' && !HTTPS_URL.test(safeValue)) return ''
    return safeValue
  },
})

/** 過濾要以 HTML 顯示的富文字；非字串一律回空字串 */
export const sanitizeRichText = (html: unknown): string =>
  typeof html === 'string' ? richTextFilter.process(html) : ''
