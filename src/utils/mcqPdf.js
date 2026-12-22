/*! PESUClaw — https://github.com/AAK1767/PESUClaw
MIT License

Copyright (c) 2026 AAK1767

Forked from PESUmate (https://github.com/mohitpaddhariya/PESUmate)
Original Copyright (c) 2026 Mohit Paddhariya

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import * as PDFLib from 'pdf-lib';
import { decodeMcqImage } from './mcqContent';

async function renderMcqBlock(fragment, width, bold) {
  const block = document.createElement("div");
  block.style.cssText = "all:initial;display:block;overflow-wrap:anywhere;color:#142945;" +
    "font:15px/1.35 Arial,sans-serif;padding:3px;width:" + Math.floor(width / 0.75 - 6) + "px";
  if (bold) block.style.fontWeight = "bold";
  block.append(fragment.cloneNode(true));
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;pointer-events:none";
  host.attachShadow({ mode: "closed" }).append(block);
  document.body.append(host);
  let w, h;
  try {
    w = block.scrollWidth;
    h = block.scrollHeight;
  } finally {
    host.remove();
  }
  if (!w || h <= 6) throw new Error("Empty diagram or formula");
  const scale = Math.min(3, 3000 / w, 4000 / h);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + canvas.width +
    '" height="' + canvas.height + '" viewBox="0 0 ' + w + ' ' + h +
    '"><foreignObject width="100%" height="100%">' +
    new XMLSerializer().serializeToString(block) + '</foreignObject></svg>';
  const image = await decodeMcqImage("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
  canvas.getContext("2d").drawImage(image, 0, 0);
  const ratio = Math.min(width / w, 640 / h);
  return { png: canvas.toDataURL(), width: w * ratio, height: h * ratio };
}

export async function createMcqPdf(title, topics, signal) {
  const pdf = await PDFLib.PDFDocument.create();
  pdf.setTitle(title + " - MCQs and answer key");
  const regular = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
  const bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const ink = PDFLib.rgb(0.08, 0.16, 0.27);
  const teal = PDFLib.rgb(0, 0.4, 0.4);
  const margin = 42;
  const width = 595 - 2 * margin;
  let page, y;

  // Standard PDF fonts lack many mathematical symbols. Rasterize just
  // those lines with the browser's fonts, keeping other text searchable.
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const supported = new Set(regular.getCharacterSet());
  const canEncode = text => Array.from(text).every(c => supported.has(c.codePointAt(0)));
  function measure(text, font, size) {
    if (canEncode(text)) return font.widthOfTextAtSize(text, size);
    ctx.font = size + "px sans-serif";
    return ctx.measureText(text).width;
  }

  function lines(text, indent = 0, font = regular, size = 11) {
    const result = [];
    const fits = value => measure(value, font, size) <= width - indent;
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/(\s+)/)) {
        if (!fits(line + word)) {
          if (line.trim()) result.push(line.trimEnd());
          line = "";
          if (!word.trim()) continue;
        }
        if (fits(word)) line += word;
        else for (const c of word) {
          if (!fits(line + c)) {
            result.push(line);
            line = "";
          }
          line += c;
        }
      }
      if (line.trim()) result.push(line.trimEnd());
    }
    return result.map(text => ({ text, indent, font, size, height: size + 4 }));
  }

  async function contentRows(prefix, content, indent, font) {
    if (typeof content === "string") return lines(prefix + " " + content, indent, font);
    const offset = font.widthOfTextAtSize(prefix, 11) + 5;
    const block = await renderMcqBlock(content.fragment, width - indent - offset, font === bold);
    return [{
      text: prefix, indent, font, size: 11, offset, block,
      height: Math.max(15, block.height + 5),
    }];
  }

  function newPage() {
    page = pdf.addPage([595, 842]);
    y = 793;
    page.drawText("PESUClaw   /   MCQs                                      " + pdf.getPageCount(), {
      x: margin, y: 24, size: 9, font: regular, color: teal,
    });
  }

  async function draw(rows) {
    for (const { text, indent, font, size, height, block, offset } of rows) {
      if (y - height < 33) newPage();
      const x = margin + indent;
      if (block) {
        const image = await pdf.embedPng(block.png);
        page.drawImage(image, {
          x: x + offset, y: y + 10 - block.height, width: block.width, height: block.height,
        });
      }
      if (canEncode(text)) {
        page.drawText(text, { x, y, font, size, color: font === bold ? teal : ink });
      } else {
        canvas.width = Math.ceil((width - indent) * 3);
        canvas.height = (size + 5) * 3;
        ctx.scale(3, 3);
        ctx.font = size + "px sans-serif";
        ctx.fillStyle = "#142945";
        ctx.fillText(text, 0, size + 1, width - indent);
        const image = await pdf.embedPng(canvas.toDataURL());
        page.drawImage(image, { x, y: y - 4, width: width - indent, height: size + 5 });
      }
      y -= height;
    }
  }

  let number = 0;
  const key = [];
  for (const topic of topics) {
    newPage();
    await draw(lines(title, 0, bold, 10));
    await draw(lines(topic.title, 0, bold, 16));
    y -= 10;
    const entries = [];
    for (const question of topic.questions) {
      signal.throwIfAborted();
      entries.push(++number + ". " + question.answer);
      try {
        const rows = await contentRows("Q" + number + ".", question.prompt, 0, bold);
        for (const [index, option] of question.options.entries()) {
          rows.push(...await contentRows(String.fromCharCode(65 + index) + ".", option, 18, regular));
        }
        const height = rows.reduce((total, row) => total + row.height, 0);
        if (height <= 760 && y - height < 33) newPage();
        await draw(rows);
      } catch (error) {
        throw new Error(topic.title + " · Q" + number + " · " + error.message);
      }
      y -= 13;
    }
    key.push({ title: topic.title, entries });
  }
  newPage();
  await draw(lines("Answer key", 0, bold, 18));
  await draw(lines(title));
  for (const group of key) {
    if (y < 105) newPage();
    y -= 14;
    await draw(lines(group.title, 0, bold, 13));
    for (let i = 0; i < group.entries.length; i += 5) {
      await draw(lines(group.entries.slice(i, i + 5).join("          ")));
    }
  }
  return pdf.save();
}
