import type { Mail, MailBlock } from "./mailer.ts";

/** What the HTML form of an email needs from the family. */
export type MailTheme = {
  /** The deep colour of the crest: the fill of the button of a `core` email. */
  deep: string;
  /** The id of the picture at the top. Null when the server could not make the picture. */
  pictureCid: string | null;
  /** The present year: the last year below the strip of a `core` email. */
  year: number;
  /**
   * The address of the folder with the typefaces of the site. Null for none.
   * Some mail programs get the typefaces, for example Apple Mail. The others show Georgia and a system typeface.
   */
  fontsUrl: string | null;
};

const INK = "#000000";
const SOFT = "#595959";
const LINE = "#d9d9d9";
const SERIF = "'Brygada 1918', Georgia, 'Times New Roman', serif";
const SANS =
  "Commissioner, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const fontFaces = (fontsUrl: string) =>
  [
    ["Commissioner", "commissioner", "100 900"],
    ["Brygada 1918", "brygada-1918", "400 700"],
  ]
    .map(
      ([family, file, weight]) =>
        `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};src:url("${fontsUrl}/${file}-latin-ext-normal.woff2") format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4;}` +
        `@font-face{font-family:"${family}";font-style:normal;font-weight:${weight};src:url("${fontsUrl}/${file}-latin-normal.woff2") format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212,U+2215;}`,
    )
    .join("");

/** The sizes and the places that are different in the two looks. */
const LOOKS = {
  heart: {
    align: "center",
    family: `margin:26px 0 30px;font-family:${SERIF};font-weight:600;font-size:30px;line-height:1.12;`,
    title: `margin:0 0 10px;font-family:${SANS};font-weight:700;font-size:22px;line-height:1.3;`,
    heading: `margin:30px 0 12px;font-family:${SANS};font-weight:700;font-size:19px;line-height:1.3;`,
    strong: "font-weight:700;",
    buttonWeight: "700",
    buttonSize: "18px",
  },
  core: {
    align: "left",
    family: `margin:22px 0 34px;font-family:${SERIF};font-weight:600;font-size:21px;line-height:1.15;`,
    title: `margin:0 0 16px;font-family:${SERIF};font-weight:500;font-size:38px;line-height:1.04;`,
    heading: `margin:34px 0 12px;font-family:${SERIF};font-weight:500;font-size:25px;line-height:1.15;`,
    strong: "font-weight:600;word-spacing:0.06em;",
    buttonWeight: "600",
    buttonSize: "17px",
  },
} as const;

/** The HTML form of an email. Each style is on its element, because many mail programs read no style sheet. */
export function renderMailHtml(mail: Mail, theme: MailTheme) {
  const look = LOOKS[mail.look];
  const isHeart = mail.look === "heart";
  const buttonFill = isHeart ? INK : theme.deep;
  let hasNote = false;

  const paragraph = (text: string, style: string) =>
    `<p style="margin:0 0 16px;${style}">${escapeHtml(text)}</p>`;

  const block = (one: MailBlock, index: number): string => {
    switch (one.kind) {
      case "title":
        return `<h1 class="title" style="${look.title}color:${INK};">${escapeHtml(one.text)}</h1>`;
      case "text": {
        // A soft line directly above the title is its first line, so the space below it is small.
        const isAboveTitle = mail.blocks[index + 1]?.kind === "title";
        return `<p style="margin:0 0 ${isAboveTitle ? 8 : 16}px;${one.soft ? `color:${SOFT};` : ""}">${escapeHtml(one.text)}</p>`;
      }
      case "facts":
        return (
          `<p style="margin:0;${look.strong}">${escapeHtml(one.strong)}</p>` +
          `<p style="margin:0 0 16px;">${one.lines.map(escapeHtml).join("<br>")}</p>`
        );
      case "quote":
        return one.paragraphs
          .map((text) => paragraph(text, `font-family:${SERIF};font-size:18.5px;line-height:1.5;`))
          .join("");
      case "heading":
        return `<h2 style="${look.heading}color:${INK};${isHeart ? "text-align:center;" : ""}">${escapeHtml(one.text)}</h2>`;
      case "rows":
        return (
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;border-top:1px solid ${LINE};">` +
          one.rows
            .map((row) => {
              const words =
                `<span style="display:block;font-weight:600;word-spacing:0.06em;color:${INK};">${escapeHtml(row.title)}</span>` +
                `<span style="display:block;font-size:15px;color:${SOFT};">${escapeHtml(row.line)}</span>`;
              const inner =
                row.url === undefined
                  ? words
                  : `<a href="${escapeHtml(row.url)}" style="display:block;text-decoration:none;color:${INK};">${words}</a>`;
              return `<tr><td align="left" style="padding:13px 0;border-bottom:1px solid ${LINE};font-family:${SANS};font-size:17px;line-height:1.45;">${inner}</td></tr>`;
            })
            .join("") +
          "</table>"
        );
      case "button": {
        const link = `<a href="${escapeHtml(one.url)}" style="display:block;padding:14px 26px;border-radius:8px;font-family:${SANS};font-size:${look.buttonSize};font-weight:${look.buttonWeight};word-spacing:0.06em;color:#ffffff;text-decoration:none;">${escapeHtml(one.label)}</a>`;
        const cell = `<td align="center" bgcolor="${buttonFill}" style="border-radius:8px;background:${buttonFill};">${link}</td>`;
        return isHeart
          ? `<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:380px;margin:26px auto 22px;"><tr>${cell}</tr></table>`
          : `<table role="presentation" class="wide" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 24px;"><tr>${cell}</tr></table>`;
      }
      case "note": {
        // The first note starts the last part of the email. In a letter, a fine line is above it.
        const top = hasNote
          ? ""
          : isHeart
            ? "margin-top:34px;"
            : `margin-top:40px;padding-top:16px;border-top:1px solid ${LINE};`;
        hasNote = true;
        const link =
          one.link === undefined
            ? ""
            : ` <a href="${escapeHtml(one.link.url)}" style="color:${SOFT};text-decoration:underline;">${escapeHtml(one.link.label)}</a>`;
        return `<p style="margin:0 0 12px;${top}font-size:14.5px;line-height:1.45;color:${SOFT};">${escapeHtml(one.text)}${link}</p>`;
      }
    }
  };

  const blocks: MailBlock[] = [...mail.blocks];
  // A button can fail in an old mail program. The address below it always works.
  const button = blocks.find((one) => one.kind === "button");
  const body =
    blocks.map(block).join("\n") +
    (button === undefined
      ? ""
      : block(
          {
            kind: "note",
            text: "If the button does not work, copy this address into your browser:",
          },
          -1,
        ).replace(
          "</p>",
          `<br><span style="word-break:break-all;overflow-wrap:anywhere;word-wrap:break-word;">${escapeHtml(button.url)}</span></p>`,
        ));

  const first = mail.blocks.find((one) => one.kind === "text");
  const preview = first?.kind === "text" ? first.text : mail.subject;
  const pictureAlt = isHeart
    ? "The rings of a tree"
    : `The rings of a tree, from its heart to the bark of ${theme.year}`;
  const picture =
    theme.pictureCid === null
      ? ""
      : `<tr><td><img src="cid:${theme.pictureCid}" width="600" alt="${pictureAlt}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>`;
  // The words of a `heart` email are in a narrow column, as on the sign-in page.
  const column = isHeart
    ? `<table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:430px;margin:0 auto;"><tr><td align="center" style="font-family:${SANS};font-size:17px;line-height:1.5;color:${INK};">${body}</td></tr></table>`
    : body;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(mail.subject)}</title>
<style>
${theme.fontsUrl === null ? "" : fontFaces(theme.fontsUrl)}
:root{color-scheme:light only;}
body{margin:0;padding:0;background:#ffffff;}
@media (max-width:480px){
.pad{padding-left:22px !important;padding-right:22px !important;}
.title{font-size:${isHeart ? "22px" : "33px"} !important;}
.wide{width:100% !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#ffffff;">${escapeHtml(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
${picture}
<tr><td class="pad" align="${look.align}" style="padding:0 32px 40px;font-family:${SANS};font-size:17px;line-height:1.5;color:${INK};">
<p style="${look.family}color:${INK};">${escapeHtml(mail.siteName)}</p>
${column}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}
