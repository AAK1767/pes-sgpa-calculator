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
async function decodeMcqImage(src) {
  const image = new Image();
  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(reject, 20000);
      image.onload = resolve;
      image.onerror = reject;
      image.src = src;
    });
  } catch {
    throw new Error("Could not decode the diagram. Check your PESU session and retry.");
  } finally {
    clearTimeout(timer);
    image.onload = image.onerror = null;
  }
  return image;
}

async function loadMcqImage(node, request) {
  let src;
  if (node.localName === "svg") {
    src = "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(node));
  } else {
    src = node.getAttribute("data-src") || node.getAttribute("src");
    const token = node.getAttribute("data-token");
    if (token) {
      const response = await request("diagram", { token });
      const blob = await response.blob();
      src = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    }
  }
  if (!/^data:image\//i.test(src)) throw new Error("Unsupported diagram");
  const image = await decodeMcqImage(src);
  const requested = node.style.width || node.getAttribute("width");
  if (/^\d+(px|%)?$/.test(requested)) {
    image.style.width = /^\d+$/.test(requested) ? requested + "px" : requested;
  }
  image.style.maxWidth = "100%";
  image.style.height = "auto";
  image.style.verticalAlign = "middle";
  return image;
}

export async function prepareContent(markup, request) {
  const template = document.createElement("template");
  template.innerHTML = markup;
  // Never attach server HTML to the page. Copy only layout elements,
  // MathML and numeric table spans. Ignore event handlers and page CSS.
  const tags = new Set("p div span br b strong i em u sup sub pre code ol ul li table tbody thead tfoot tr td th".split(" "));
  const mathTags = new Set("math mrow mi mn mo mtext mspace ms mfrac msqrt mroot mstyle mpadded mphantom msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd semantics".split(" "));
  async function copyChildren(source, parent) {
    for (const child of source.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        parent.append(child.data);
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.localName;
      if (["script", "style", "input", "annotation", "annotation-xml"].includes(tag)) continue;
      if (tag === "img" || tag === "svg") {
        parent.append(await loadMcqImage(child, request));
        continue;
      }
      if (tag === "canvas" && !child.querySelector("img,svg")) {
        throw new Error("Interactive canvas has no printable image");
      }
      const math = mathTags.has(tag);
      if (!math && !tags.has(tag)) {
        await copyChildren(child, parent);
        continue;
      }
      const el = math ? document.createElementNS("http://www.w3.org/1998/Math/MathML", tag)
        : document.createElement(tag);
      if (tag === "td" || tag === "th") {
        el.colSpan = child.colSpan;
        el.rowSpan = child.rowSpan;
        el.style.cssText = "padding:3px 6px;border:1px solid #8294a1";
      }
      if (tag === "table") el.style.cssText = "border-collapse:collapse;max-width:100%";
      if (tag === "pre") el.style.whiteSpace = "pre-wrap";
      if (tag === "p" || tag === "pre") el.style.margin = "2px 0";
      if (tag === "math" && child.getAttribute("display") === "block") el.setAttribute("display", "block");
      await copyChildren(child, el);
      parent.append(el);
    }
  }

  const root = template.content;
  if (!root.querySelector("img,svg,math,canvas,table,pre,sup,sub")) {
    root.querySelectorAll("br,p,div,li").forEach(el => el.after("\n"));
    return root.textContent.replace(/\u00a0/g, " ").trim().replace(/[ \t]*\n\s*/g, "\n").replace(/\t/g, "    ");
  }
  const fragment = document.createDocumentFragment();
  await copyChildren(root, fragment);
  return { fragment };
}

export { decodeMcqImage };
