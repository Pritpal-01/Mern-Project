import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { XMLParser } from "fast-xml-parser";
import { strFromU8, unzipSync } from "fflate";

export const MAX_SOURCE_TEXT_CHARS = 500000;
export const MAX_KNOWLEDGEBASE_TEXT_BYTES = 8 * 1024 * 1024;
const MAX_XLSX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: false,
  parseTagValue: false,
  processEntities: false
});

function extractionError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function tooMuchTextError() {
  const error = new Error("This file extracts to more than 500,000 characters. Split it into smaller files and upload them separately.");
  error.status = 413;
  return error;
}

function checkTextSize(text) {
  if (text.length > MAX_SOURCE_TEXT_CHARS) throw tooMuchTextError();
  return text;
}

function cellToText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") {
    return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, name) => {
      const standardEntities = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };
      if (name[0] !== "#") return standardEntities[name.toLowerCase()] || entity;
      const codePoint = name[1].toLowerCase() === "x"
        ? Number.parseInt(name.slice(2), 16)
        : Number.parseInt(name.slice(1), 10);
      return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    });
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(cellToText).join("");
  if (typeof value === "object") {
    if (value["#text"] !== undefined) return cellToText(value["#text"]);
    return Object.entries(value)
      .filter(([key]) => !key.startsWith("@_"))
      .map(([, child]) => cellToText(child))
      .join("");
  }
  return "";
}

function asArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function columnIndex(reference) {
  const letters = /^([A-Z]+)/i.exec(reference || "")?.[1]?.toUpperCase();
  if (!letters) return -1;
  return [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

async function extractPdf(buffer) {
  if (buffer.length < 5 || buffer.toString("ascii", 0, 5) !== "%PDF-") {
    throw extractionError("This file does not look like a PDF.");
  }
  let document;
  try {
    document = await getDocument({ data: new Uint8Array(buffer) }).promise;
    const pages = [];
    let length = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const text = (await page.getTextContent()).items
        .map((item) => "str" in item ? item.str : "")
        .filter(Boolean)
        .join(" ");
      length += text.length;
      if (length > MAX_SOURCE_TEXT_CHARS) throw tooMuchTextError();
      pages.push(text);
      page.cleanup();
    }
    const extracted = pages.join("\n\n").trim();
    if (!extracted) throw extractionError("No selectable text was found in the PDF. Scanned PDFs need OCR, which is not included.");
    return extracted;
  } catch (error) {
    if (error.status) throw error;
    throw extractionError("Could not read this PDF. Check that it is valid and not password-protected.");
  } finally {
    if (document) await document.destroy();
  }
}

async function extractXlsx(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw extractionError("This file does not look like an .xlsx workbook.");
  }
  try {
    let expandedBytes = 0;
    let tooLarge = false;
    const files = unzipSync(buffer, {
      filter(file) {
        const isSheet = /^xl\/worksheets\/sheet\d+\.xml$/i.test(file.name);
        const isSharedStrings = file.name === "xl/sharedStrings.xml";
        if (!isSheet && !isSharedStrings) return false;
        expandedBytes += file.originalSize || 0;
        if (expandedBytes > MAX_XLSX_UNCOMPRESSED_BYTES) {
          tooLarge = true;
          return false;
        }
        return true;
      }
    });
    if (tooLarge) {
      const error = new Error("This workbook expands beyond the 20 MB parsing limit.");
      error.status = 413;
      throw error;
    }

    const sharedStringsFile = files["xl/sharedStrings.xml"];
    const sharedStrings = sharedStringsFile
      ? asArray(xmlParser.parse(strFromU8(sharedStringsFile)).sst?.si).map(cellToText)
      : [];
    const sheetFiles = Object.keys(files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
      .sort((left, right) => Number(left.match(/sheet(\d+)\.xml$/i)?.[1]) - Number(right.match(/sheet(\d+)\.xml$/i)?.[1]));
    if (!sheetFiles.length) throw extractionError("No worksheets were found in this .xlsx workbook.");

    const lines = [];
    let length = 0;
    for (const filename of sheetFiles) {
      const worksheet = xmlParser.parse(strFromU8(files[filename])).worksheet;
      for (const row of asArray(worksheet?.sheetData?.row)) {
        const cells = [];
        for (const cell of asArray(row.c)) {
          const index = columnIndex(cell["@_r"]);
          if (index < 0 || index >= 16384) continue;
          const type = cell["@_t"];
          let value = cellToText(cell.v);
          if (type === "s") value = sharedStrings[Number(value)] || "";
          else if (type === "inlineStr") value = cellToText(cell.is);
          cells[index] = value;
        }
        const line = cells.map((value) => value || "").join("\t").trim();
        if (!line) continue;
        length += line.length + 1;
        if (length > MAX_SOURCE_TEXT_CHARS) throw tooMuchTextError();
        lines.push(line);
      }
    }
    const extracted = lines.join("\n").trim();
    if (!extracted) throw extractionError("No cell text was found in this workbook.");
    return extracted;
  } catch (error) {
    if (error.status) throw error;
    throw extractionError("Could not read this .xlsx workbook. Check that it is valid and not encrypted.");
  }
}

export async function extractKnowledgeFile(file) {
  const filename = file.originalname.split(/[\\/]/).pop() || "Uploaded file";
  const extension = filename.toLowerCase().match(/\.[^.]+$/)?.[0];
  if (extension === ".pdf") return { title: filename, content: await extractPdf(file.buffer) };
  if (extension === ".xlsx") return { title: filename, content: await extractXlsx(file.buffer) };

  const content = file.buffer.toString("utf8").replace(/^\uFEFF/, "").trim();
  if (content.includes("\u0000")) throw extractionError("This text file is not valid UTF-8 text.");
  if (!content) throw extractionError("This file contains no text.");
  return { title: filename, content: checkTextSize(content) };
}
