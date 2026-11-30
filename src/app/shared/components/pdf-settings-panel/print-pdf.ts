const PRINT_FRAME_ID = 'pdf-print-frame';

// Opens the browser's print dialog for a PDF (an object URL from the print screens). The PDF loads in a hidden
// frame, which is kept until the next print because the dialog is open after this returns. If the browser
// won't print from the frame, the PDF opens in a new tab, where it can be printed.
export function printPdf(url: string, doc: Document = document): void {
  removePrintFrame(doc);
  const frame = doc.createElement('iframe');
  frame.id = PRINT_FRAME_ID;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0';
  frame.onload = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (e) {
      window.open(url, '_blank');
    }
  };
  frame.src = url;
  doc.body.appendChild(frame);
}

export function removePrintFrame(doc: Document = document): void {
  doc.getElementById(PRINT_FRAME_ID)?.remove();
}
