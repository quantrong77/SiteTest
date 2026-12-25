// CSP không cho style="…" trong HTML (style-src không có 'unsafe-inline'). Chuỗi HTML của js/ui ghi biến CSS động
// (độ rộng cột, mức thụt, phần trăm thanh tiến độ, góc xoay ảnh) ở data-sv="--tên:giá trị;--tên-2:…"; hàm này chép
// sang element.style bằng CSSOM — CSP cho phép. Chỉ nhận thuộc tính tùy biến (--…), không nhận thuộc tính CSS khác.
// MutationObserver chạy trước lần vẽ kế tiếp nên không thấy nháy.
const ATTR = 'data-sv';

export function applyStyleVars(el: Element) {
  const style = (el as HTMLElement).style;
  if (!style) return;
  for (const part of (el.getAttribute(ATTR) || '').split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    if (/^--[\w-]+$/.test(name)) style.setProperty(name, part.slice(i + 1).trim());
  }
}

function scan(node: Node) {
  if (!(node instanceof Element)) return;
  if (node.hasAttribute(ATTR)) applyStyleVars(node);
  node.querySelectorAll(`[${ATTR}]`).forEach(applyStyleVars);
}

export function watchStyleVars(root: Element = document.documentElement) {
  scan(root);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'attributes') applyStyleVars(m.target as Element);
      else m.addedNodes.forEach(scan);
    }
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: [ATTR] });
}
