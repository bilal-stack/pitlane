/**
 * Web only: expo-print's web version calls window.print() on the app itself and ignores
 * the HTML. Print the report from a hidden frame instead, so the browser's dialog shows
 * the report (and offers Save as PDF).
 */
export function printHtmlOnWeb(html: string): Promise<void> {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc) return Promise.reject(new Error('No document'));
  return new Promise((resolve, reject) => {
    const frame = doc.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    frame.onload = () => {
      try {
        frame.contentWindow!.focus();
        frame.contentWindow!.print();
        resolve();
      } catch (e) {
        reject(e);
      } finally {
        setTimeout(() => frame.remove(), 1000);
      }
    };
    frame.srcdoc = html;
    doc.body.appendChild(frame);
  });
}
