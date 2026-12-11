import * as pdfjsLib from "./lib/pdf.min.mjs";

const api = globalThis.browser ?? globalThis.chrome;
pdfjsLib.GlobalWorkerOptions.workerSrc = api.runtime.getURL("lib/pdf.worker.min.mjs");

const params = new URLSearchParams(location.search);
const fileUrl = params.get("file");
const container = document.getElementById("pdf-content");

async function renderPdfWithImages(url) {
  if (!url) {
    container.innerHTML = "<p>No PDF file URL provided.</p>";
    return;
  }

  try {
    const pdf = await pdfjsLib.getDocument(url).promise;
    container.innerHTML = "";

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.35 });

      const pageRow = document.createElement("section");
      pageRow.className = "pdf-page-row";

      // 1. Left side: Full visual PDF page (preserves all images, charts, figures)
      const visualCol = document.createElement("div");
      visualCol.className = "pdf-visual";
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      visualCol.appendChild(canvas);

      // 2. Right side: Live HTML text blocks for Lumicat (Bionic, Fonts, TTS, AI)
      const textCol = document.createElement("article");
      textCol.className = "pdf-text";
      const textContent = await page.getTextContent();

      let currentPara = [];
      let lastY = null;
      for (const item of textContent.items) {
        const y = item.transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 18 && currentPara.length) {
          const pEl = document.createElement("p");
          pEl.textContent = currentPara.join(" ").replace(/\s+/g, " ").trim();
          if (pEl.textContent) textCol.appendChild(pEl);
          currentPara = [];
        }
        currentPara.push(item.str);
        lastY = y;
      }
      if (currentPara.length) {
        const pEl = document.createElement("p");
        pEl.textContent = currentPara.join(" ").replace(/\s+/g, " ").trim();
        if (pEl.textContent) textCol.appendChild(pEl);
      }

      pageRow.append(visualCol, textCol);
      container.appendChild(pageRow);
    }
  } catch (err) {
    container.innerHTML = `<p>Could not load this PDF (${err?.message || "access blocked by browser"}). If it is a local file, enable "Allow access to file URLs" in your browser's extension settings.</p>`;
  }
}

renderPdfWithImages(fileUrl);