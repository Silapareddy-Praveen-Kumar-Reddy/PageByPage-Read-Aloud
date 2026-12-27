globalThis.__pbpExtract = function (source) {
  const clone = source.cloneNode(true);
  let article = null;
  try { article = new Readability(clone).parse(); } catch {}
  const holder = new DOMParser().parseFromString(article?.content || "", "text/html");
  const selector = "h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,figcaption";
  let paragraphs = [...holder.querySelectorAll(selector)]
    .filter(node => !node.querySelector(selector))
    .map(node => node.textContent.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!paragraphs.length) {
    const body = source.body?.innerText ?? source.body?.textContent ?? "";
    paragraphs = body.split(/\n+/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  }
  return { title: article?.title || source.title || "", paragraphs };
};
