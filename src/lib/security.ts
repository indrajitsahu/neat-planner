// One place for the checks every user-supplied URL, file, string and HTML snippet goes through.

const SAFE_DATA_IMAGE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;

// https links and raster data images only; javascript:, vbscript:, data:text/html and SVG data are refused
export function sanitizeUrl(url: string | null | undefined): string {
  const u = (url ?? "").trim();
  if (SAFE_DATA_IMAGE.test(u)) return u;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

// Stickers only: SVG shown through <img> never runs scripts, so inline SVG data is allowed there
export function sanitizeStickerSrc(url: string | null | undefined): string {
  const u = (url ?? "").trim();
  return u.startsWith("data:image/svg+xml") ? u : sanitizeUrl(u);
}

const BLOCKED_EXT = /\.(svg|svgz|html?|xhtml|js|mjs|cjs|exe|bat|sh|cmd|php|ps1|vbs|jar|msi|scr|com)$/i;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const ATTACHMENT_TYPES = [
  ...IMAGE_TYPES,
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const ATTACHMENT_EXT = /\.(pdf|png|jpe?g|webp|gif|txt|csv|xlsx|docx)$/i;

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // before re-encoding
export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

export class FileRejected extends Error {}

// Images are re-encoded through a canvas afterwards, which also drops EXIF and any appended payload
export function validateImageFile(file: File) {
  if (BLOCKED_EXT.test(file.name) || !IMAGE_TYPES.includes(file.type))
    throw new FileRejected(`"${file.name}" isn't supported. Use a PNG, JPEG, WebP or GIF image.`);
  if (file.size > MAX_IMAGE_BYTES) throw new FileRejected(`"${file.name}" is too large (max 15 MB).`);
}

export function validateAttachmentFile(file: File) {
  if (BLOCKED_EXT.test(file.name) || !ATTACHMENT_EXT.test(file.name) || (file.type && !ATTACHMENT_TYPES.includes(file.type)))
    throw new FileRejected(`"${file.name}" isn't allowed. Attach a PDF, image, TXT, CSV, XLSX or DOCX file.`);
  if (file.size > MAX_ATTACHMENT_BYTES) throw new FileRejected(`"${file.name}" is over 2 MB.`);
}

// Drops null bytes and control characters (keeps tab and newline) and caps the length
export function sanitizeText(input: string | null | undefined, maxLength = 2000): string {
  return (input ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "").slice(0, maxLength);
}

export const LIMITS = { title: 200, message: 2000, note: 5000, email: 254, name: 80 } as const;

// Rich-text pages: keep formatting tags, drop scripts, event handlers and unsafe URLs
const ALLOWED_TAGS = new Set(
  "B STRONG I EM U S STRIKE DEL MARK SPAN DIV P BR HR H1 H2 H3 H4 UL OL LI BLOCKQUOTE FONT SUB SUP CODE PRE A IMG".split(" "),
);
const ALLOWED_ATTRS = new Set(["style", "color", "href", "src", "alt", "align", "class", "data-checked"]);

export function sanitizeHtml(html: string): string {
  if (typeof window === "undefined" || !html) return html ?? "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild!;
  const walk = (el: Element) => {
    for (const child of [...el.children]) {
      if (!ALLOWED_TAGS.has(child.tagName)) {
        // Unknown wrappers keep their text; script-like elements go entirely
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|SVG|MATH|TEMPLATE|FORM|INPUT|BUTTON|TEXTAREA|SELECT)$/.test(child.tagName)) child.remove();
        else {
          walk(child);
          child.replaceWith(...child.childNodes);
        }
        continue;
      }
      for (const a of [...child.attributes]) {
        const name = a.name.toLowerCase();
        if (!ALLOWED_ATTRS.has(name)) child.removeAttribute(a.name);
        else if ((name === "href" || name === "src") && !sanitizeUrl(a.value)) child.removeAttribute(a.name);
        else if (name === "style" && /url\s*\(|expression\s*\(|javascript:/i.test(a.value)) child.removeAttribute(a.name);
      }
      if (child.tagName === "A") {
        child.setAttribute("rel", "noopener noreferrer");
        child.setAttribute("target", "_blank");
      }
      walk(child);
    }
  };
  walk(root);
  return root.innerHTML;
}
